import { AvisPushService } from "../../push/avis-push.service.js";
import { Injectable } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { DataSource, EntityManager, In, Repository } from "typeorm";
import { EmploiDuTempsEntity } from "../entities/emploi-du-temps.entity.js";
import { SeanceEntity } from "../entities/seance.entity.js";
import { SemestreEntity } from "../entities/semestre.entity.js";
import { AnneeAcademiqueEntity } from "../entities/annee-academique.entity.js";
import { ClasseEntity } from "../entities/classe.entity.js";
import { EvenementAcademiqueEntity } from "../entities/evenement-academique.entity.js";
import { SalleEntity } from "../entities/salle.entity.js";
import { UeEntity } from "../entities/ue.entity.js";
import { EnseignantEntity } from "../../identity/entities/enseignant.entity.js";
import { InscriptionEntity } from "../../dossier/entities/inscription.entity.js";
import { genererId } from "../../common/util/id-generator.js";
import { ajouterJours, heureHM, lundiDe, aujourdhui as dateDuJour } from "../../common/util/dates.js";
import { avecContrainteFk } from "../../common/util/avec-contrainte-fk.js";
import { ConflitException, InterditException, IntrouvableException, InvalideException } from "../../common/exceptions/domain-exception.js";
import { chevauche, compteDansLeVolume, dansValidite, datesDesSeances, dureeEnHeures, estNonAssuree, pariteSemestreLmd, periodeCourante, plafonnerAuVolume } from "../regles.js";
import { suspendLesCours } from "../entities/enums.js";
import type { Role } from "../../auth/roles.js";
import { RELATIONS_SEANCE_VUE, SeanceVueService } from "./seance-vue.service.js";
import { voitToutEtablissement, type Perimetre } from "../perimetre.js";

/** Rôles/identité de l'appelant, pour la visibilité (CU4, CU5) : un étudiant ne voit que sa classe, un
 * enseignant ne voit que ses propres séances, sauf s'il cumule un rôle administratif ET demande le périmètre
 * `etablissement` (écrans Scolarité/Direction) - voir `voitToutEtablissement`. */
export type ContexteAppelant = { roles: Role[]; utilisateurId?: string; perimetre?: Perimetre };

/** Une séance non assurée est une trace : ni annulée, ni réaffectée après coup. Seul un rattrapage est possible. */
const NON_ASSUREE_FIGEE = "Cette séance n'a pas été assurée : elle reste tracée comme telle. Programmez plutôt un rattrapage.";

@Injectable()
export class SeancesService {
  constructor(
    @InjectRepository(EmploiDuTempsEntity) private readonly creneaux: Repository<EmploiDuTempsEntity>,
    @InjectRepository(SeanceEntity) private readonly seances: Repository<SeanceEntity>,
    @InjectRepository(SemestreEntity) private readonly semestres: Repository<SemestreEntity>,
    @InjectRepository(AnneeAcademiqueEntity) private readonly annees: Repository<AnneeAcademiqueEntity>,
    @InjectRepository(InscriptionEntity) private readonly inscriptions: Repository<InscriptionEntity>,
    @InjectRepository(EnseignantEntity) private readonly enseignants: Repository<EnseignantEntity>,
    @InjectRepository(ClasseEntity) private readonly classes: Repository<ClasseEntity>,
    @InjectRepository(EvenementAcademiqueEntity) private readonly evenementsAcademiques: Repository<EvenementAcademiqueEntity>,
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
      .leftJoinAndSelect("edt.classe", "classe")
      .leftJoinAndSelect("edt.salle", "salleCreneau")
      .leftJoinAndSelect("edt.enseignant", "titulaire")
      .leftJoinAndSelect("edt.semestre", "semestre")
      .leftJoinAndSelect("s.remplacant", "remplacant")
      .leftJoinAndSelect("s.salle", "salle")
      .leftJoinAndSelect("s.reportDe", "reportDe")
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
    if (filtres.semestreId) qb.andWhere("edt.semestreId = :semestreId", { semestreId: filtres.semestreId });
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

  /** Publie tous les créneaux `brouillon` du semestre puis matérialise les séances manquantes de
   * TOUS ses créneaux (déjà publiés ou tout juste publiés) - idempotent, ne régénère jamais une date existante.
   * Saute les dates couvertes par un congé/une session d'examens/de rattrapage (calendrier académique)
   * qui concerne la parité LMD de la classe du créneau (ou tout le monde) : pas de séance générée un jour où
   * les cours sont officiellement suspendus. Plafonnée au volume horaire : pour une ECUE et une classe, la
   * génération s'arrête dès que les séances prévues ou faites couvrent le volume de l'ECUE ; les dates
   * restantes du semestre sont comptées dans `horsVolume`. */
  async publierSemestre(semestreId: string): Promise<{ creneauxPublies: number; seancesCreees: number; datesSuspendues: number; horsVolume: number }> {
    return this.dataSource.transaction(async (manager) => {
      const semestre = await manager.getRepository(SemestreEntity).findOne({ where: { id: semestreId } });
      if (!semestre) throw new IntrouvableException("Semestre introuvable.");

      const repoCreneaux = manager.getRepository(EmploiDuTempsEntity);
      const resultatMaj = await repoCreneaux.update({ semestreId, statut: "brouillon" }, { statut: "publie" });

      const tousLesCreneaux = await repoCreneaux.find({ where: { semestreId } });
      const repoSeances = manager.getRepository(SeanceEntity);
      const repoClasses = manager.getRepository(ClasseEntity);
      const repoEvenements = manager.getRepository(EvenementAcademiqueEntity);

      const evenementsSuspendants = (await repoEvenements.find({ where: { anneeId: semestre.anneeId } })).filter((e) => suspendLesCours(e.type));
      const classesParId = new Map((await repoClasses.find()).map((c) => [c.id, c]));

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
        const { ueId, classeId } = creneaux[0];
        const niveau = classesParId.get(classeId)?.niveau;
        const parite = niveau ? pariteSemestreLmd(niveau, semestre.ordre) : null;
        const suspendueA = (date: string) => evenementsSuspendants.some((e) => e.dateDebut <= date && date <= e.dateFin && (e.semestresConcernes === null || e.semestresConcernes === parite));

        const idsDuGroupe = new Set(creneaux.map((c) => c.id));
        const dejaPlanifiees = seancesExistantes
          .filter((s) => idsDuGroupe.has(s.emploiDuTempsId) && compteDansLeVolume(s, maintenant))
          .reduce((t, s) => t + dureeEnHeures(s.heureDebut, s.heureFin), 0);

        const candidates: { creneau: EmploiDuTempsEntity; date: string; heureDebut: string; heureFin: string }[] = [];
        for (const creneau of creneaux) {
          const datesExistantes = new Set(seancesExistantes.filter((s) => s.emploiDuTempsId === creneau.id).map((s) => s.date));
          // Un créneau borné (changement d'enseignant) ne produit des séances que sur sa période de validité.
          for (const date of datesDesSeances(creneau.jour, semestre.dateDebut, semestre.dateFin)) {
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

      return { creneauxPublies: resultatMaj.affected ?? 0, seancesCreees, datesSuspendues, horsVolume };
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

  /** Ne mute jamais la séance d'origine au-delà de son statut - crée une nouvelle ligne, trace d'audit
   * complète. Refuse un report dans le passé ou au-delà de la fin du semestre du créneau. */
  async reporter(id: string, nouvelleDate: string, motif?: string): Promise<SeanceEntity> {
    const nouvelle = await this.dataSource.transaction(async (manager) => {
      const repoSeances = manager.getRepository(SeanceEntity);
      const original = await repoSeances.findOne({ where: { id }, relations: { emploiDuTemps: true } });
      if (!original) throw new IntrouvableException("Séance introuvable.");
      if (original.statut !== "prevue") throw new InvalideException("Seule une séance à venir peut être reportée.");
      // Séance non assurée : le report devient un rattrapage. L'original reste « prévue », donc non assurée -
      // la trace de l'absence de l'enseignant n'est jamais effacée - et un seul rattrapage est permis.
      const rattrapage = estNonAssuree(original);
      if (rattrapage && (await repoSeances.exists({ where: { reportDeId: original.id } }))) {
        throw new ConflitException("Un rattrapage est déjà programmé pour cette séance non assurée.");
      }

      const semestre = await manager.getRepository(SemestreEntity).findOne({ where: { id: original.emploiDuTemps.semestreId } });
      const aujourdhui = dateDuJour();
      if (nouvelleDate === original.date) throw new InvalideException("La nouvelle date est celle de la séance : rien à reporter.");
      if (nouvelleDate < aujourdhui) throw new InvalideException("Impossible de reporter une séance dans le passé.");
      if (semestre && nouvelleDate < semestre.dateDebut) throw new InvalideException("Impossible de reporter une séance avant le début du semestre.");
      if (semestre && nouvelleDate > semestre.dateFin) throw new InvalideException("Impossible de reporter une séance au-delà de la fin du semestre.");
      if (new Date(`${nouvelleDate}T12:00:00`).getDay() === 0) throw new InvalideException("Impossible de reporter une séance un dimanche.");
      // Même créneau horaire à la nouvelle date : la classe, l'enseignant et la salle doivent y être libres.
      await this.exigerCreneauLibre(manager, {
        date: nouvelleDate,
        heureDebut: original.heureDebut,
        heureFin: original.heureFin,
        classeId: original.emploiDuTemps.classeId,
        enseignantId: original.remplacantId ?? original.emploiDuTemps.enseignantId,
        salleId: original.salleId ?? original.emploiDuTemps.salleId,
      });

      void motif; // conservé pour une future colonne "motif de report" si le besoin est confirmé.

      const nouvelle = repoSeances.create({
        id: genererId("sea"),
        emploiDuTempsId: original.emploiDuTempsId,
        date: nouvelleDate,
        heureDebut: original.heureDebut,
        heureFin: original.heureFin,
        statut: "prevue",
        reportDeId: original.id,
      });
      await avecContrainteFk(() => repoSeances.save(nouvelle), "Ce créneau a déjà une séance à cette date.");

      if (!rattrapage) {
        original.statut = "reportee";
        await repoSeances.save(original);
      }
      return nouvelle;
    });
    // Après la validation de la transaction : le service de notification relit les deux séances.
    void this.avis.seanceReportee(id, nouvelle.id);
    return nouvelle;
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

  /** Refuse une date où la classe, l'enseignant (remplaçant compris) ou la salle (salle modifiée comprise) ont
   * déjà une séance prévue ou en cours qui chevauche l'horaire - utilisé par le report. */
  private async exigerCreneauLibre(
    manager: EntityManager,
    cible: { date: string; heureDebut: string; heureFin: string; classeId: string; enseignantId: string; salleId: string },
  ): Promise<void> {
    const autres = await manager
      .getRepository(SeanceEntity)
      .createQueryBuilder("s")
      .innerJoinAndSelect("s.emploiDuTemps", "edt")
      .where("s.date = :date", { date: cible.date })
      .andWhere("s.statut IN (:...statuts)", { statuts: ["prevue", "en_cours"] })
      .getMany();
    for (const a of autres.filter((x) => chevauche(cible, x))) {
      if (a.emploiDuTemps.classeId === cible.classeId) throw new ConflitException(`La classe a déjà une séance le ${cible.date} à cette heure.`);
      if ((a.remplacantId ?? a.emploiDuTemps.enseignantId) === cible.enseignantId) throw new ConflitException(`L'enseignant a déjà une séance le ${cible.date} à cette heure.`);
      if ((a.salleId ?? a.emploiDuTemps.salleId) === cible.salleId) throw new ConflitException(`La salle est déjà occupée le ${cible.date} à cette heure.`);
    }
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
