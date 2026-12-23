import { Injectable } from "@nestjs/common";
import { sansIndefinis } from "../../common/util/sans-indefinis.js";
import { InjectRepository } from "@nestjs/typeorm";
import { DataSource, EntityManager, In, Repository } from "typeorm";
import { EmploiDuTempsEntity } from "../entities/emploi-du-temps.entity.js";
import { AnneeAcademiqueEntity } from "../entities/annee-academique.entity.js";
import { UeEntity } from "../entities/ue.entity.js";
import { UeAnneeEntity } from "../entities/ue-annee.entity.js";
import { SemestreAnneeEntity } from "../entities/semestre-annee.entity.js";
import { EnseignantEntity } from "../../identity/entities/enseignant.entity.js";
import { InscriptionEntity } from "../../dossier/entities/inscription.entity.js";
import { genererId } from "../../common/util/id-generator.js";
import { avecContrainteFk } from "../../common/util/avec-contrainte-fk.js";
import { ConflitException, IntrouvableException, InvalideException } from "../../common/exceptions/domain-exception.js";
import { anneeCourante, chevauche, incoherenceClasseUe, periodesSeRecouvrent, validitesSeRecouvrent, type Validite } from "../regles.js";
import type { CreerCreneauDto, ModifierCreneauDto } from "../dto/creneau.dto.js";
import { creneauVue, RELATIONS_CRENEAU_VUE } from "./creneau-vue.js";
import type { ContexteAppelant } from "./seances.service.js";
import { voitToutEtablissement } from "../perimetre.js";
import { aujourdhui as dateDuJour } from "../../common/util/dates.js";
import { cleSemestreAnnee, cleVerrouCreneaux, periodesDuCreneau, RELATIONS_PERIODE_CRENEAU, semestresAnneeParCle } from "./semestres-annee.js";
import { resoudreClasseAnnee } from "./classes-annees.js";
import { NiveauEntity } from "../entities/niveau.entity.js";
import { ParcoursEntity } from "../entities/parcours.entity.js";

const JOURS_ORDRE = ["lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi"];

type ChampsCreneau = { heureDebut: string; heureFin: string; jour: string; ueId: string; enseignantId: string; classeAnneeId: string } & Validite;
type Cible = { anneeId: string; periodes: SemestreAnneeEntity[]; salleId: string | null };

export type FiltresCreneaux = { semestreAnneeId?: string; anneeId?: string; semestreId?: string; classeId?: string; classeAnneeId?: string };

/** Classe de l'année où l'étudiant est inscrit (actif ou redoublant) pour l'année courante, ou `null`. */
export async function classeAnneeActuelleDe(manager: EntityManager, etudiantId: string): Promise<string | null> {
  const annee = anneeCourante(await manager.getRepository(AnneeAcademiqueEntity).find(), dateDuJour());
  if (!annee) return null;
  const inscription = await manager.getRepository(InscriptionEntity).findOne({ where: { etudiantId, classeAnnee: { anneeId: annee.id }, statut: In(["actif", "redoublant"]) } });
  return inscription?.classeAnneeId ?? null;
}

/**
 * Le créneau désigne un ECUE et une classe d'une année : son semestre est celui de l'UE de l'ECUE, daté pour l'année de
 * la classe dans `semestres_annees`. Un créneau ne peut chevaucher, le même jour, un autre créneau de la même année dont
 * le semestre se déroule en même temps (licence et master compris) et qui partage l'enseignant, la classe ou la salle
 * (celle de la classe pour l'année : deux classes qui ont la même salle ne peuvent pas y avoir cours en même temps).
 * Vérification + insertion dans la même transaction, sérialisées par un verrou consultatif Postgres sur
 * `(année, jour)` - sans lui, deux créations concurrentes pourraient toutes deux lire « pas de conflit ».
 */
@Injectable()
export class CreneauxService {
  constructor(
    @InjectRepository(EmploiDuTempsEntity) private readonly creneaux: Repository<EmploiDuTempsEntity>,
    @InjectRepository(SemestreAnneeEntity) private readonly semestresAnnees: Repository<SemestreAnneeEntity>,
    private readonly dataSource: DataSource,
  ) {}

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
      .leftJoinAndSelect("edt.classeAnnee", "classeAnnee")
      .leftJoinAndSelect("classeAnnee.classe", "classe")
      .leftJoinAndSelect("classeAnnee.salle", "salle")
      .leftJoinAndSelect("edt.enseignant", "enseignant")
      .where("1=1");
    if (anneeId) qb.andWhere("classeAnnee.anneeId = :anneeId", { anneeId });
    if (semestreId) qb.andWhere("unite.semestreId = :semestreId", { semestreId });
    if (filtres.classeId) qb.andWhere("classeAnnee.classeId = :classeId", { classeId: filtres.classeId });
    if (filtres.classeAnneeId) qb.andWhere("edt.classeAnneeId = :classeAnneeId", { classeAnneeId: filtres.classeAnneeId });

    const personnel = voitToutEtablissement(appelant.roles, appelant.perimetre);
    if (!personnel) {
      qb.andWhere("edt.statut = 'publie'");
      if (appelant.roles.includes("etudiant")) {
        const maClasse = await classeAnneeActuelleDe(this.dataSource.manager, appelant.utilisateurId as string);
        qb.andWhere("edt.classeAnneeId = :maClasse", { maClasse: maClasse ?? "__aucune__" });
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

  /** Champs du DTO avec la classe de l'année résolue (`classeAnneeId`, ou `classeId` + `anneeId`). */
  private async champsDe(manager: EntityManager, dto: Partial<CreerCreneauDto>, existant?: EmploiDuTempsEntity): Promise<Partial<ChampsCreneau>> {
    const { classeId, anneeId, classeAnneeId, ...reste } = sansIndefinis(dto);
    const champs: Partial<ChampsCreneau> = { ...reste };
    if (classeAnneeId || classeId || anneeId) {
      let ref = { classeAnneeId, classeId, anneeId };
      // Modification partielle : la classe seule garde l'année du créneau, l'année seule garde sa classe.
      if (!classeAnneeId && existant && (!classeId || !anneeId)) {
        const actuelle = await resoudreClasseAnnee(manager, { classeAnneeId: existant.classeAnneeId });
        ref = { classeAnneeId: undefined, classeId: classeId ?? actuelle.classeId, anneeId: anneeId ?? actuelle.anneeId };
      }
      if (!ref.classeAnneeId && ref.classeId && !ref.anneeId) ref = { ...ref, anneeId: await this.anneeDeLaClassePourEcue(manager, ref.classeId, dto.ueId ?? existant?.ueId) };
      champs.classeAnneeId = (await resoudreClasseAnnee(manager, ref)).id;
    }
    return champs;
  }

  /** Année d'un créneau désigné par sa seule classe : celle où la classe est ouverte (`classes_annees`) et où l'UE de
   * l'ECUE l'est aussi (`ues_annees`). Rien n'est deviné : aucune ou plusieurs années possibles → l'année est demandée. */
  private async anneeDeLaClassePourEcue(manager: EntityManager, classeId: string, ueId: string | undefined): Promise<string> {
    const lignes: { anneeId: string }[] = ueId
      ? await manager.query(
          `SELECT ca."anneeId" FROM "classes_annees" ca
             JOIN "ues" ec ON ec."id" = $2
             JOIN "ues_annees" ua ON ua."uniteId" = ec."uniteId" AND ua."anneeId" = ca."anneeId"
            WHERE ca."classeId" = $1`,
          [classeId, ueId],
        )
      : [];
    if (lignes.length === 1) return lignes[0].anneeId;
    if (lignes.length === 0) throw new IntrouvableException("Cette classe n'est ouverte pour aucune année où l'UE de cet ECUE est ouverte : précisez l'année (anneeId) ou ouvrez la classe et l'UE pour l'année.");
    throw new InvalideException("Cette classe et cet ECUE sont ouverts sur plusieurs années : précisez l'année (anneeId).");
  }

  async creer(dto: CreerCreneauDto) {
    const cree = await this.dataSource.transaction(async (manager) => {
      const champs = (await this.champsDe(manager, dto)) as ChampsCreneau;
      const cible = await this.verifierReferences(manager, champs);
      await manager.query("SELECT pg_advisory_xact_lock(hashtext($1))", [cleVerrouCreneaux(cible.anneeId, champs.jour)]);
      await this.verifierAbsenceConflit(manager, champs, cible, null);
      const repo = manager.getRepository(EmploiDuTempsEntity);
      return repo.save(repo.create(Object.assign({ id: genererId("edt"), statut: "brouillon" as const }, champs) as EmploiDuTempsEntity));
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
      const changements = await this.champsDe(manager, dto, existant);
      const futur: ChampsCreneau = { ...existant, ...changements };
      const cible = await this.verifierReferences(manager, futur);
      await manager.query("SELECT pg_advisory_xact_lock(hashtext($1))", [cleVerrouCreneaux(cible.anneeId, futur.jour)]);
      await this.verifierAbsenceConflit(manager, futur, cible, id);
      Object.assign(existant, changements);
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
   * classe est compatible avec l'UE de l'ECUE (filière, cycle, niveau, parcours), l'UE est ouverte pour l'année de la
   * classe et son semestre y est daté. Renvoie l'année, le semestre daté et la salle du créneau.
   */
  private async verifierReferences(manager: EntityManager, c: ChampsCreneau): Promise<Cible> {
    if (c.heureFin <= c.heureDebut) throw new InvalideException("L'heure de fin du créneau doit être postérieure à son heure de début.");
    const ue = await manager.getRepository(UeEntity).findOne({ where: { id: c.ueId }, relations: { unite: { semestre: true } } });
    if (!ue) throw new IntrouvableException("ECUE introuvable.");
    const ca = await resoudreClasseAnnee(manager, { classeAnneeId: c.classeAnneeId });
    if (!(await manager.getRepository(EnseignantEntity).exists({ where: { id: c.enseignantId } }))) {
      throw new InvalideException("L'enseignant choisi n'est pas un enseignant de l'établissement.");
    }
    const { unite } = ue;
    const [niveauClasse, niveauUe, parcoursUe] = await Promise.all([
      ca.classe.niveauId ? manager.getRepository(NiveauEntity).findOne({ where: { id: ca.classe.niveauId } }) : null,
      manager.getRepository(NiveauEntity).findOne({ where: { id: unite.niveauId } }),
      unite.parcoursId ? manager.getRepository(ParcoursEntity).findOne({ where: { id: unite.parcoursId } }) : null,
    ]);
    const raison = incoherenceClasseUe({ ...ca.classe, nom: ca.libelle }, unite, ue.nom, {
      niveauClasse: niveauClasse?.libelle,
      niveauUe: niveauUe?.libelle,
      parcoursUe: parcoursUe?.nom,
    });
    if (raison) throw new InvalideException(raison);
    if (!(await manager.getRepository(UeAnneeEntity).exists({ where: { uniteId: unite.id, anneeId: ca.anneeId } }))) {
      throw new InvalideException(`L'UE ${unite.code} n'est pas ouverte pour l'année « ${ca.annee.libelle} » : ouvrez-la d'abord pour cette année.`);
    }
    const periode = (await semestresAnneeParCle(manager, [ca.anneeId])).get(cleSemestreAnnee(ca.anneeId, unite.semestreId));
    if (!periode) {
      throw new InvalideException(`Le semestre S${unite.semestre.numero} n'est pas encore ouvert dans l'année « ${ca.annee.libelle} » : ajoutez-le d'abord à l'année, avec ses dates.`);
    }
    return { anneeId: ca.anneeId, periodes: [periode], salleId: ca.salleId };
  }

  /** Mêmes jour et heure, périodes qui se recouvrent (dates des semestres, puis validité des créneaux). */
  private async verifierAbsenceConflit(manager: EntityManager, champs: ChampsCreneau, cible: Cible, idAExclure: string | null): Promise<void> {
    const candidats = (
      await manager.getRepository(EmploiDuTempsEntity).find({ where: { jour: champs.jour as EmploiDuTempsEntity["jour"], classeAnnee: { anneeId: cible.anneeId } }, relations: RELATIONS_PERIODE_CRENEAU })
    ).filter((c) => c.id !== idAExclure);
    const periodes = await semestresAnneeParCle(manager, [cible.anneeId]);

    for (const c of candidats) {
      const autres = periodesDuCreneau(c, periodes);
      if (!autres.some((a) => cible.periodes.some((p) => periodesSeRecouvrent(a, p)))) continue;
      if (!chevauche(champs, c) || !validitesSeRecouvrent(champs, c)) continue;
      if (c.enseignantId === champs.enseignantId) throw new ConflitException("Cet enseignant a déjà un créneau sur ce jour à cette heure.");
      if (c.classeAnneeId === champs.classeAnneeId) throw new ConflitException("Cette classe a déjà un créneau sur ce jour à cette heure.");
      if (cible.salleId && c.classeAnnee.salleId === cible.salleId) {
        throw new ConflitException(`La salle de cette classe est déjà occupée sur ce jour à cette heure (classe ${c.classeAnnee.libelle}).`);
      }
    }
  }
}
