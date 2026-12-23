import { Injectable } from "@nestjs/common";
import { sansIndefinis } from "../../common/util/sans-indefinis.js";
import { InjectRepository } from "@nestjs/typeorm";
import { DataSource, EntityManager, Repository } from "typeorm";
import { EmploiDuTempsEntity } from "../entities/emploi-du-temps.entity.js";
import { AnneeAcademiqueEntity } from "../entities/annee-academique.entity.js";
import { UeEntity } from "../entities/ue.entity.js";
import { ClasseEntity } from "../entities/classe.entity.js";
import { SemestreAnneeEntity } from "../entities/semestre-annee.entity.js";
import { EnseignantEntity } from "../../identity/entities/enseignant.entity.js";
import { InscriptionEntity } from "../../dossier/entities/inscription.entity.js";
import { genererId } from "../../common/util/id-generator.js";
import { avecContrainteFk } from "../../common/util/avec-contrainte-fk.js";
import { ConflitException, IntrouvableException, InvalideException } from "../../common/exceptions/domain-exception.js";
import { chevauche, incoherenceClasseUe, periodeCourante, periodesSeRecouvrent, validitesSeRecouvrent, type Validite } from "../regles.js";
import type { CreerCreneauDto, ModifierCreneauDto } from "../dto/creneau.dto.js";
import { creneauVue, RELATIONS_CRENEAU_VUE } from "./creneau-vue.js";
import type { ContexteAppelant } from "./seances.service.js";
import { voitToutEtablissement } from "../perimetre.js";
import { aujourdhui as dateDuJour } from "../../common/util/dates.js";
import { cleSemestreAnnee, cleVerrouCreneaux, periodesDuCreneau, RELATIONS_PERIODE_CRENEAU, semestresAnneeParCle } from "./semestres-annee.js";
import { ordreNiveauDuSemestre } from "../regles.js";

const JOURS_ORDRE = ["lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi"];

type ChampsCreneau = { heureDebut: string; heureFin: string; jour: string; ueId: string; enseignantId: string; classeId: string } & Validite;

export type FiltresCreneaux = { semestreAnneeId?: string; anneeId?: string; semestreId?: string; classeId?: string };

/**
 * Le créneau ne porte pas de semestre : son année et son semestre se lisent dans l'UE de son ECUE, et les dates de ce
 * semestre dans `semestres_annees`. Un créneau ne peut chevaucher, le même jour, un autre créneau de la même année dont
 * le semestre se déroule en même temps (licence et master compris) et qui partage l'enseignant, la classe ou la salle
 * (celle de la classe : deux classes qui ont la même salle ne peuvent pas y avoir cours en même temps).
 * Vérification + insertion dans la même transaction, sérialisées par un verrou consultatif Postgres sur
 * `(année, jour)` - sans lui, deux créations concurrentes pourraient toutes deux lire « pas de conflit ».
 */
@Injectable()
export class CreneauxService {
  constructor(
    @InjectRepository(EmploiDuTempsEntity) private readonly creneaux: Repository<EmploiDuTempsEntity>,
    @InjectRepository(AnneeAcademiqueEntity) private readonly annees: Repository<AnneeAcademiqueEntity>,
    @InjectRepository(SemestreAnneeEntity) private readonly semestresAnnees: Repository<SemestreAnneeEntity>,
    @InjectRepository(InscriptionEntity) private readonly inscriptions: Repository<InscriptionEntity>,
    private readonly dataSource: DataSource,
  ) {}

  private async classeActuelleDe(etudiantId: string): Promise<string | null> {
    const annee = periodeCourante(await this.annees.find(), dateDuJour());
    if (!annee) return null;
    const inscription = await this.inscriptions.findOne({ where: { etudiantId, anneeId: annee.id } });
    return inscription && (inscription.statut === "actif" || inscription.statut === "redoublant") ? inscription.classeId : null;
  }

  /** Un créneau au brouillon n'est visible ni des étudiants ni des enseignants. Un enseignant qui cumule
   * un rôle administratif ne voit tous les créneaux que s'il demande le périmètre `etablissement`. */
  async lister(filtres: FiltresCreneaux = {}, appelant: ContexteAppelant) {
    let { anneeId, semestreId } = filtres;
    if (filtres.semestreAnneeId) {
      const periode = await this.semestresAnnees.findOne({ where: { id: filtres.semestreAnneeId } });
      if (!periode) throw new IntrouvableException("Semestre de l'année introuvable.");
      ({ anneeId, semestreId } = periode);
    }
    const qb = this.creneaux
      .createQueryBuilder("edt")
      .leftJoinAndSelect("edt.ue", "ue")
      .leftJoinAndSelect("ue.unite", "unite")
      .leftJoinAndSelect("unite.semestres", "uniteSemestre")
      .leftJoinAndSelect("uniteSemestre.semestre", "semestreUe")
      .leftJoinAndSelect("edt.classe", "classe")
      .leftJoinAndSelect("classe.salle", "salle")
      .leftJoinAndSelect("classe.niveau", "niveau")
      .leftJoinAndSelect("edt.enseignant", "enseignant")
      .where("1=1");
    if (anneeId) qb.andWhere("unite.anneeId = :anneeId", { anneeId });
    if (semestreId) {
      qb.andWhere(`EXISTS (SELECT 1 FROM "unites_enseignement_semestres" us WHERE us."uniteId" = unite.id AND us."semestreId" = :semestreId)`, { semestreId });
      qb.andWhere(`niveau.ordre = (SELECT (sm."numero" + 1) / 2 FROM "semestres" sm WHERE sm."id" = :semestreId)`);
    }
    if (filtres.classeId) qb.andWhere("edt.classeId = :classeId", { classeId: filtres.classeId });

    const personnel = voitToutEtablissement(appelant.roles, appelant.perimetre);
    if (!personnel) {
      qb.andWhere("edt.statut = 'publie'");
      if (appelant.roles.includes("etudiant")) {
        const maClasse = await this.classeActuelleDe(appelant.utilisateurId as string);
        qb.andWhere("edt.classeId = :maClasse", { maClasse: maClasse ?? "__aucune__" });
      } else if (appelant.roles.includes("enseignant")) {
        qb.andWhere("edt.enseignantId = :moi", { moi: appelant.utilisateurId });
      }
    }

    const creneaux = await qb.getMany();
    return creneaux.map(creneauVue).sort((a, b) => JOURS_ORDRE.indexOf(a.jour) - JOURS_ORDRE.indexOf(b.jour) || a.heureDebut.localeCompare(b.heureDebut));
  }

  private async avecRelations(id: string): Promise<EmploiDuTempsEntity> {
    const creneau = await this.creneaux.findOne({ where: { id }, relations: RELATIONS_CRENEAU_VUE });
    if (!creneau) throw new IntrouvableException("Créneau introuvable.");
    return creneau;
  }

  async creer(dto: CreerCreneauDto) {
    const cree = await this.dataSource.transaction(async (manager) => {
      const periode = await this.verifierReferences(manager, dto);
      await manager.query("SELECT pg_advisory_xact_lock(hashtext($1))", [cleVerrouCreneaux(periode.anneeId, dto.jour)]);
      await this.verifierAbsenceConflit(manager, dto, periode, null);
      const repo = manager.getRepository(EmploiDuTempsEntity);
      return repo.save(repo.create(Object.assign({ id: genererId("edt"), statut: "brouillon" as const }, dto)));
    });
    return creneauVue(await this.avecRelations(cree.id));
  }

  async modifier(id: string, dto: ModifierCreneauDto) {
    await this.dataSource.transaction(async (manager) => {
      const repo = manager.getRepository(EmploiDuTempsEntity);
      const existant = await repo.findOne({ where: { id } });
      if (!existant) throw new IntrouvableException("Créneau introuvable.");
      // Publié = séances déjà générées d'après cet horaire, cette classe et cet enseignant : les changer ici
      // laisserait les séances sur l'ancien horaire et déplacerait l'historique des présences vers une autre classe.
      if (existant.statut === "publie") {
        throw new ConflitException("Ce créneau est publié et ses séances sont générées : annulez plutôt une séance, ou changez d'enseignant (affectations).");
      }
      const futur: ChampsCreneau = { ...existant, ...sansIndefinis(dto) };
      const periode = await this.verifierReferences(manager, futur);
      await manager.query("SELECT pg_advisory_xact_lock(hashtext($1))", [cleVerrouCreneaux(periode.anneeId, futur.jour)]);
      await this.verifierAbsenceConflit(manager, futur, periode, id);
      Object.assign(existant, sansIndefinis(dto));
      await repo.save(existant);
    });
    return creneauVue(await this.avecRelations(id));
  }

  async supprimer(id: string): Promise<void> {
    const existant = await this.creneaux.findOne({ where: { id } });
    if (!existant) throw new IntrouvableException("Créneau introuvable.");
    await avecContrainteFk(() => this.creneaux.delete({ id }), "Ce créneau a déjà des séances matérialisées.");
  }

  /**
   * Toutes les références existent, l'enseignant est bien un enseignant, le créneau finit après avoir commencé, la
   * classe suit le parcours de l'UE de l'ECUE à un niveau où se déroule l'un de ses semestres, et ces semestres sont
   * datés dans l'année de l'UE. Renvoie les semestres datés du créneau (ceux du niveau de la classe).
   */
  private async verifierReferences(manager: EntityManager, c: ChampsCreneau): Promise<{ anneeId: string; periodes: SemestreAnneeEntity[]; salleId: string }> {
    if (c.heureFin <= c.heureDebut) throw new InvalideException("L'heure de fin du créneau doit être postérieure à son heure de début.");
    const ue = await manager.getRepository(UeEntity).findOne({ where: { id: c.ueId }, relations: { unite: { semestres: { semestre: true }, parcours: true, annee: true } } });
    if (!ue) throw new IntrouvableException("ECUE introuvable.");
    const classe = await manager.getRepository(ClasseEntity).findOne({ where: { id: c.classeId }, relations: { niveau: true } });
    if (!classe) throw new IntrouvableException("Classe introuvable.");
    if (!(await manager.getRepository(EnseignantEntity).exists({ where: { id: c.enseignantId } }))) {
      throw new InvalideException("L'enseignant choisi n'est pas un enseignant de l'établissement.");
    }
    const { unite } = ue;
    const semestres = (unite.semestres ?? []).map((us) => us.semestre);
    const raison = incoherenceClasseUe({ nom: classe.nom, parcoursId: classe.parcoursId, ordreNiveau: classe.niveau.ordre }, unite, semestres, ue.nom, {
      niveauClasse: classe.niveau.libelle,
      parcoursUe: unite.parcours.nom,
    });
    if (raison) throw new InvalideException(raison);
    const duNiveau = semestres.filter((s) => ordreNiveauDuSemestre(s.numero) === classe.niveau.ordre);
    const parCle = await semestresAnneeParCle(manager, [unite.anneeId]);
    const periodes: SemestreAnneeEntity[] = [];
    for (const s of duNiveau) {
      const periode = parCle.get(cleSemestreAnnee(unite.anneeId, s.id));
      if (!periode) {
        throw new InvalideException(`Le semestre S${s.numero} n'est pas encore ouvert dans l'année « ${unite.annee.libelle} » : ajoutez-le d'abord à l'année, avec ses dates.`);
      }
      periodes.push(periode);
    }
    return { anneeId: unite.anneeId, periodes, salleId: classe.salleId };
  }

  /** Mêmes jour et heure, périodes qui se recouvrent (dates des semestres, puis validité des créneaux). */
  private async verifierAbsenceConflit(manager: EntityManager, champs: ChampsCreneau, cible: { anneeId: string; periodes: SemestreAnneeEntity[]; salleId: string }, idAExclure: string | null): Promise<void> {
    const candidats = (await manager.getRepository(EmploiDuTempsEntity).find({ where: { jour: champs.jour as EmploiDuTempsEntity["jour"] }, relations: RELATIONS_PERIODE_CRENEAU }))
      .filter((c) => c.id !== idAExclure && c.ue.unite.anneeId === cible.anneeId);
    const periodes = await semestresAnneeParCle(manager, [cible.anneeId]);

    for (const c of candidats) {
      const autres = periodesDuCreneau(c, periodes);
      if (!autres.some((a) => cible.periodes.some((p) => periodesSeRecouvrent(a, p)))) continue;
      if (!chevauche(champs, c) || !validitesSeRecouvrent(champs, c)) continue;
      if (c.enseignantId === champs.enseignantId) throw new ConflitException("Cet enseignant a déjà un créneau sur ce jour à cette heure.");
      if (c.classeId === champs.classeId) throw new ConflitException("Cette classe a déjà un créneau sur ce jour à cette heure.");
      if (c.classe.salleId === cible.salleId) throw new ConflitException(`La salle de cette classe est déjà occupée sur ce jour à cette heure (classe ${c.classe.nom}).`);
    }
  }
}
