import { AvisPushService } from "../../push/avis-push.service.js";
import { Injectable } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { DataSource, In, Repository } from "typeorm";
import { EmploiDuTempsEntity } from "../entities/emploi-du-temps.entity.js";
import { SeanceEntity } from "../entities/seance.entity.js";
import { SemestreEntity } from "../entities/semestre.entity.js";
import { SemestreAnneeEntity } from "../entities/semestre-annee.entity.js";
import { AnneeAcademiqueEntity } from "../entities/annee-academique.entity.js";
import { EvenementAcademiqueEntity } from "../entities/evenement-academique.entity.js";
import { SalleEntity } from "../entities/salle.entity.js";
import { UeEntity } from "../entities/ue.entity.js";
import { EnseignantEntity } from "../../identity/entities/enseignant.entity.js";
import { InscriptionEntity } from "../../dossier/entities/inscription.entity.js";
import { genererId } from "../../common/util/id-generator.js";
import { ajouterJours, heureHM, lundiDe, aujourdhui as dateDuJour } from "../../common/util/dates.js";
import { ConflitException, InterditException, IntrouvableException, InvalideException } from "../../common/exceptions/domain-exception.js";
import { chevauche, compteDansLeVolume, dansValidite, datesDesSeances, dureeEnHeures, estNonAssuree, periodeCourante, plafonnerAuVolume } from "../regles.js";
import { suspendLesCours, type PariteSemestre } from "../entities/enums.js";
import type { Role } from "../../auth/roles.js";
import { RELATIONS_SEANCE_VUE, SeanceVueService } from "./seance-vue.service.js";
import { voitToutEtablissement, type Perimetre } from "../perimetre.js";

/** Rôles/identité de l'appelant, pour la visibilité (CU4, CU5) : un étudiant ne voit que sa classe, un
 * enseignant ne voit que ses propres séances, sauf s'il cumule un rôle administratif ET demande le périmètre
 * `etablissement` (écrans Scolarité/Direction) - voir `voitToutEtablissement`. */
export type ContexteAppelant = { roles: Role[]; utilisateurId?: string; perimetre?: Perimetre };

/** Une séance non assurée est une trace : ni annulée, ni réaffectée, ni déplacée après coup. */
const NON_ASSUREE_FIGEE = "Cette séance n'a pas été assurée : elle reste tracée comme telle.";

@Injectable()
export class SeancesService {
  constructor(
    @InjectRepository(SeanceEntity) private readonly seances: Repository<SeanceEntity>,
    @InjectRepository(AnneeAcademiqueEntity) private readonly annees: Repository<AnneeAcademiqueEntity>,
    @InjectRepository(InscriptionEntity) private readonly inscriptions: Repository<InscriptionEntity>,
    @InjectRepository(EnseignantEntity) private readonly enseignants: Repository<EnseignantEntity>,
    private readonly dataSource: DataSource,
    private readonly seanceVues: SeanceVueService,
    private readonly avis: AvisPushService,
  ) {}

  /** Classe où l'étudiant est inscrit (actif/redoublant) pour l'année académique courante - `null` si aucune.
   * Doublon volontaire de `InscriptionsService.classeActuelle` (module Dossier) : importer `DossierModule` ici
   * créerait un cycle (Dossier a besoin de `SeanceVueService`, exporté par ce module). */
  private async classeActuelleDe(etudiantId: string): Promise<string | null> {
    const annee = periodeCourante(await this.annees.find(), dateDuJour());
    if (!annee) return null;
    const inscription = await this.inscriptions.findOne({ where: { etudiantId, anneeId: annee.id } });
    return inscription && (inscription.statut === "actif" || inscription.statut === "redoublant") ? inscription.classeId : null;
  }

  /** CU4, CU5 : un créneau au brouillon n'est visible ni des étudiants ni des enseignants ; un étudiant ne
   * voit que sa classe ; un enseignant sans rôle administratif ne voit que ses propres séances. */
  async lister(filtres: { semestreId?: string; enseignantId?: string; classeId?: string; ueId?: string; statut?: string; du?: string; au?: string } = {}, appelant: ContexteAppelant) {
    const du = filtres.du ?? lundiDe(dateDuJour());
    const au = filtres.au ?? ajouterJours(du, 6);
    const personnel = voitToutEtablissement(appelant.roles, appelant.perimetre);

    const qb = this.seances
      .createQueryBuilder("s")
      .leftJoinAndSelect("s.emploiDuTemps", "edt")
      .leftJoinAndSelect("edt.ue", "ue")
      .leftJoinAndSelect("ue.unite", "unite")
      .leftJoinAndSelect("edt.classe", "classe")
      .leftJoinAndSelect("edt.salle", "salleCreneau")
      .leftJoinAndSelect("edt.enseignant", "titulaire")
      .leftJoinAndSelect("s.remplacant", "remplacant")
      .leftJoinAndSelect("s.salle", "salle")
      .where("s.date >= :du AND s.date <= :au", { du, au })
      .andWhere("edt.statut = 'publie'")
      .orderBy("s.date", "ASC")
      .addOrderBy("s.heureDebut", "ASC");

    if (!personnel) {
      if (appelant.roles.includes("etudiant")) {
        const maClasse = await this.classeActuelleDe(appelant.utilisateurId as string);
        qb.andWhere("edt.classeId = :maClasse", { maClasse: maClasse ?? "__aucune__" });
      } else if (appelant.roles.includes("enseignant")) {
        qb.andWhere("(edt.enseignantId = :moi OR s.remplacantId = :moi)", { moi: appelant.utilisateurId });
      }
    }
    // Le semestre se lit dans l'UE de l'ECUE (RG3). `semestreId` accepte un semestre d'une année
    // (`semestres_annees.id`, cas des écrans) ou un semestre du catalogue (S1…S10, toutes années confondues).
    if (filtres.semestreId) {
      qb.andWhere(
        `(unite.semestreId = :semestreId OR EXISTS (SELECT 1 FROM semestres_annees sa WHERE sa.id = :semestreId AND sa."anneeId" = unite.anneeId AND sa."semestreId" = unite.semestreId))`,
        { semestreId: filtres.semestreId },
      );
    }
    if (filtres.enseignantId) qb.andWhere("(edt.enseignantId = :enseignantId OR s.remplacantId = :enseignantId)", { enseignantId: filtres.enseignantId });
    if (filtres.classeId) qb.andWhere("edt.classeId = :classeId", { classeId: filtres.classeId });
    if (filtres.ueId) qb.andWhere("edt.ueId = :ueId", { ueId: filtres.ueId });
    if (filtres.statut === "non_assuree" || filtres.statut === "prevue") {
      // « prevue » ne désigne plus que les séances à venir ; une séance prévue dont l'heure de fin est passée
      // est « non assurée » (voir `estNonAssuree`). Heures `HH:MM` stockées en texte : comparaison lexicale sûre.
      const passee = "(s.date < :jour OR (s.date = :jour AND s.heureFin <= :heure))";
      qb.andWhere("s.statut = 'prevue'").andWhere(filtres.statut === "non_assuree" ? passee : `NOT ${passee}`, { jour: dateDuJour(), heure: heureHM(new Date()) });
    } else if (filtres.statut) qb.andWhere("s.statut = :statut", { statut: filtres.statut });

    return this.seanceVues.construire(await qb.getMany());
  }

  private async chargerAvecRelations(id: string): Promise<SeanceEntity> {
    const seance = await this.seances.findOne({ where: { id }, relations: RELATIONS_SEANCE_VUE });
    if (!seance) throw new IntrouvableException("Séance introuvable.");
    return seance;
  }

  /** Vérifie qu'`appelant` peut consulter cette séance (personnel, enseignant concerné, ou étudiant de la
   * classe) puis renvoie sa `SeanceVue` - lève 403 sinon. */
  async obtenirVue(id: string, appelant: ContexteAppelant) {
    const seance = await this.chargerAvecRelations(id);
    const personnel = appelant.roles.includes("direction") || appelant.roles.includes("scolarite");
    if (!personnel) {
      const enseignantConcerne = seance.emploiDuTemps.enseignantId === appelant.utilisateurId || seance.remplacantId === appelant.utilisateurId;
      if (appelant.roles.includes("enseignant") && !enseignantConcerne) throw new InterditException();
      if (appelant.roles.includes("etudiant") && (await this.classeActuelleDe(appelant.utilisateurId as string)) !== seance.emploiDuTemps.classeId) {
        throw new InterditException();
      }
    }
    return this.seanceVues.une(seance);
  }

  /** Semestre.publier() : publie, pour un semestre d'une année (`semestres_annees`), tous les créneaux
   * `brouillon` dont l'ECUE appartient à une UE de ce semestre et de cette année (RG3 : un ECUE se déroule dans
   * le semestre de son UE), puis matérialise les séances manquantes de TOUS ces créneaux entre les dates du
   * semestre - idempotent, ne régénère jamais une date existante.
   * Saute les dates couvertes par un congé/une session d'examens/de rattrapage (calendrier académique) qui
   * concerne la parité du semestre (impairs/pairs, lue dans le catalogue S1…S10) ou tout le monde. Plafonnée au
   * volume horaire : pour une ECUE et une classe, la génération s'arrête dès que les séances prévues ou faites
   * couvrent le volume de l'ECUE ; les dates restantes du semestre sont comptées dans `horsVolume`. */
  async publierSemestre(semestreAnneeId: string): Promise<{ creneauxPublies: number; seancesCreees: number; datesSuspendues: number; horsVolume: number }> {
    return this.dataSource.transaction(async (manager) => {
      const semestreAnnee = await manager.getRepository(SemestreAnneeEntity).findOne({ where: { id: semestreAnneeId } });
      if (!semestreAnnee) throw new IntrouvableException("Semestre introuvable.");
      const semestre = await manager.getRepository(SemestreEntity).findOne({ where: { id: semestreAnnee.semestreId } });
      if (!semestre) throw new IntrouvableException("Semestre introuvable.");
      const parite: PariteSemestre = semestre.numero % 2 === 1 ? "impairs" : "pairs";

      const repoCreneaux = manager.getRepository(EmploiDuTempsEntity);
      const tousLesCreneaux = await repoCreneaux
        .createQueryBuilder("edt")
        .innerJoin("edt.ue", "ue")
        .innerJoin("ue.unite", "unite")
        .where("unite.anneeId = :anneeId AND unite.semestreId = :semestreId", { anneeId: semestreAnnee.anneeId, semestreId: semestreAnnee.semestreId })
        .getMany();

      const aPublier = tousLesCreneaux.filter((c) => c.statut === "brouillon");
      if (aPublier.length) await repoCreneaux.update({ id: In(aPublier.map((c) => c.id)) }, { statut: "publie" });

      const repoSeances = manager.getRepository(SeanceEntity);
      const evenementsSuspendants = (await manager.getRepository(EvenementAcademiqueEntity).find({ where: { anneeId: semestreAnnee.anneeId } })).filter(
        (e) => suspendLesCours(e.type) && (e.semestresConcernes === null || e.semestresConcernes === parite),
      );
      const suspendueA = (date: string) => evenementsSuspendants.some((e) => e.dateDebut <= date && date <= e.dateFin);

      const volumeParUe = new Map((await manager.getRepository(UeEntity).find({ where: { id: In([...new Set(tousLesCreneaux.map((c) => c.ueId))]) } })).map((u) => [u.id, u.volumeHoraire]));
      const seancesExistantes = tousLesCreneaux.length
        ? await repoSeances.find({ where: { emploiDuTempsId: In(tousLesCreneaux.map((c) => c.id)) }, select: { emploiDuTempsId: true, date: true, heureDebut: true, heureFin: true, statut: true } })
        : [];

      let seancesCreees = 0;
      let datesSuspendues = 0;
      let horsVolume = 0;

      // Le volume horaire se consomme par ECUE et par classe, tous créneaux confondus (deux cours par semaine,
      // changement d'enseignant) : on regroupe les créneaux avant de plafonner.
      const groupes = new Map<string, EmploiDuTempsEntity[]>();
      for (const creneau of tousLesCreneaux) {
        const cle = `${creneau.ueId}|${creneau.classeId}`;
        groupes.set(cle, [...(groupes.get(cle) ?? []), creneau]);
      }

      const maintenant = new Date();
      for (const creneaux of groupes.values()) {
        const { ueId } = creneaux[0];
        const idsDuGroupe = new Set(creneaux.map((c) => c.id));
        const dejaPlanifiees = seancesExistantes
          .filter((s) => idsDuGroupe.has(s.emploiDuTempsId) && compteDansLeVolume(s, maintenant))
          .reduce((t, s) => t + dureeEnHeures(s.heureDebut, s.heureFin), 0);

        const candidates: { creneau: EmploiDuTempsEntity; date: string; heureDebut: string; heureFin: string }[] = [];
        for (const creneau of creneaux) {
          const datesExistantes = new Set(seancesExistantes.filter((s) => s.emploiDuTempsId === creneau.id).map((s) => s.date));
          // Un créneau borné (changement d'enseignant) ne produit des séances que sur sa période de validité.
          for (const date of datesDesSeances(creneau.jour, semestreAnnee.dateDebut, semestreAnnee.dateFin)) {
            if (datesExistantes.has(date) || !dansValidite(creneau, date)) continue;
            if (suspendueA(date)) {
              datesSuspendues++;
              continue;
            }
            candidates.push({ creneau, date, heureDebut: creneau.heureDebut, heureFin: creneau.heureFin });
          }
        }

        const retenues = plafonnerAuVolume(candidates, dejaPlanifiees, volumeParUe.get(ueId) ?? 0);
        horsVolume += candidates.length - retenues.length;
        for (const { creneau, date } of retenues) {
          await repoSeances.save(
            repoSeances.create({ id: genererId("sea"), emploiDuTempsId: creneau.id, date, heureDebut: creneau.heureDebut, heureFin: creneau.heureFin, statut: "prevue" }),
          );
          seancesCreees++;
        }
      }

      return { creneauxPublies: aPublier.length, seancesCreees, datesSuspendues, horsVolume };
    });
  }

  async obtenir(id: string): Promise<SeanceEntity> {
    const seance = await this.seances.findOne({ where: { id }, relations: { emploiDuTemps: true } });
    if (!seance) throw new IntrouvableException("Séance introuvable.");
    return seance;
  }

  async annuler(id: string): Promise<SeanceEntity> {
    const seance = await this.obtenir(id);
    if (seance.statut !== "prevue") throw new InvalideException("Seule une séance à venir peut être annulée.");
    if (estNonAssuree(seance)) throw new InvalideException(NON_ASSUREE_FIGEE);
    seance.statut = "annulee";
    const annulee = await this.seances.save(seance);
    void this.avis.seanceAnnulee(seance.id);
    return annulee;
  }

  async changerSalle(id: string, salleId: string): Promise<SeanceEntity> {
    const seance = await this.obtenir(id);
    if (!(await this.dataSource.getRepository(SalleEntity).exists({ where: { id: salleId } }))) throw new IntrouvableException("Salle introuvable.");
    if (seance.statut !== "prevue" && seance.statut !== "en_cours") throw new InvalideException("Cette séance n'est plus modifiable.");
    if (estNonAssuree(seance)) throw new InvalideException(NON_ASSUREE_FIGEE);

    const conflit = await this.seances
      .createQueryBuilder("s")
      .where("s.date = :date", { date: seance.date })
      .andWhere("s.id != :id", { id: seance.id })
      .andWhere("s.statut IN (:...statuts)", { statuts: ["prevue", "en_cours"] })
      .andWhere("COALESCE(s.salleId, (SELECT edt.\"salleId\" FROM emplois_du_temps edt WHERE edt.id = s.\"emploiDuTempsId\")) = :salleId", { salleId })
      .getMany();
    if (conflit.some((c) => chevauche(seance, c))) throw new ConflitException("Cette salle est déjà occupée à cette heure.");

    seance.salleId = salleId;
    const enregistree = await this.seances.save(seance);
    void this.avis.salleChangee(seance.id);
    return enregistree;
  }

  /** lecture : enseignants sans conflit d'horaire ce jour-là (hors titulaire du créneau). */
  async remplacantsPossibles(id: string): Promise<EnseignantEntity[]> {
    const seance = await this.obtenir(id);
    const occupes = await this.seances
      .createQueryBuilder("s")
      .leftJoin("s.emploiDuTemps", "edt")
      .where("s.date = :date", { date: seance.date })
      .andWhere("s.id != :id", { id: seance.id })
      .andWhere("s.statut IN (:...statuts)", { statuts: ["prevue", "en_cours"] })
      .select(["s.heureDebut", "s.heureFin", "s.remplacantId", "edt.enseignantId"])
      .getRawMany<{ s_heureDebut: string; s_heureFin: string; s_remplacantId: string | null; edt_enseignantId: string }>();

    const indisponibles = new Set(
      occupes.filter((o) => chevauche(seance, { heureDebut: o.s_heureDebut, heureFin: o.s_heureFin })).map((o) => o.s_remplacantId ?? o.edt_enseignantId),
    );
    indisponibles.add(seance.emploiDuTemps.enseignantId);

    // Tri en mémoire : `nom` est chiffré au repos (non déterministe), pas de ORDER BY SQL possible dessus.
    const qb = this.enseignants.createQueryBuilder("e");
    if (indisponibles.size > 0) qb.where("e.id NOT IN (:...ids)", { ids: [...indisponibles] });
    return (await qb.getMany()).sort((a, b) => a.nom.localeCompare(b.nom));
  }

  async affecterRemplacant(id: string, enseignantId: string | null): Promise<SeanceEntity> {
    const seance = await this.obtenir(id);
    if (seance.statut !== "prevue" && seance.statut !== "en_cours") throw new InvalideException("Cette séance n'est plus modifiable.");
    if (estNonAssuree(seance)) throw new InvalideException(NON_ASSUREE_FIGEE);
    if (enseignantId === null) {
      seance.remplacantId = null;
      return this.seances.save(seance);
    }
    const possibles = await this.remplacantsPossibles(id);
    if (!possibles.some((e) => e.id === enseignantId)) throw new ConflitException("Cet enseignant n'est pas disponible sur ce créneau.");
    seance.remplacantId = enseignantId;
    const enregistree = await this.seances.save(seance);
    void this.avis.remplacantDesigne(seance.id);
    return enregistree;
  }
}
