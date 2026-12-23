import { AvisPushService } from "../../push/avis-push.service.js";
import { Injectable } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { DataSource, In, Repository } from "typeorm";
import { EmploiDuTempsEntity } from "../entities/emploi-du-temps.entity.js";
import { SeanceEntity } from "../entities/seance.entity.js";
import { AnneeAcademiqueEntity } from "../entities/annee-academique.entity.js";
import { UeEntity } from "../entities/ue.entity.js";
import { EnseignantEntity } from "../../identity/entities/enseignant.entity.js";
import { InscriptionEntity } from "../../dossier/entities/inscription.entity.js";
import { genererId } from "../../common/util/id-generator.js";
import { ajouterJours, heureHM, lundiDe, aujourdhui as dateDuJour } from "../../common/util/dates.js";
import { ConflitException, InterditException, IntrouvableException, InvalideException } from "../../common/exceptions/domain-exception.js";
import { chevauche, compteDansLeVolume, dansValidite, datesDesSeances, dureeEnHeures, estNonAssuree, periodeCourante, plafonnerAuVolume } from "../regles.js";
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
      .leftJoinAndSelect("classe.salle", "salle")
      .leftJoinAndSelect("edt.enseignant", "titulaire")
      .where("s.date >= :du AND s.date <= :au", { du, au })
      .andWhere("edt.statut = 'publie'")
      .orderBy("s.date", "ASC")
      .addOrderBy("s.heureDebut", "ASC");

    if (!personnel) {
      if (appelant.roles.includes("etudiant")) {
        const maClasse = await this.classeActuelleDe(appelant.utilisateurId as string);
        qb.andWhere("edt.classeId = :maClasse", { maClasse: maClasse ?? "__aucune__" });
      } else if (appelant.roles.includes("enseignant")) {
        qb.andWhere("edt.enseignantId = :moi", { moi: appelant.utilisateurId });
      }
    }
    // Les semestres se lisent dans l'UE de l'ECUE. `semestreId` accepte un semestre d'une année
    // (`semestres_annees.id`, cas des écrans) ou un semestre d'un parcours (toutes années confondues) ; la séance doit
    // en plus tomber dans les dates de ce semestre pour l'année (une UE peut couvrir plusieurs semestres).
    if (filtres.semestreId) {
      qb.andWhere(
        `(EXISTS (SELECT 1 FROM unites_enseignement_semestres us JOIN semestres_annees sa ON sa."semestreId" = us."semestreId" AND sa."anneeId" = unite."anneeId"
                  WHERE us."uniteId" = unite.id AND (us."semestreId" = :semestreId OR sa.id = :semestreId) AND s.date BETWEEN sa."dateDebut" AND sa."dateFin"))`,
        { semestreId: filtres.semestreId },
      );
    }
    if (filtres.enseignantId) qb.andWhere("edt.enseignantId = :enseignantId", { enseignantId: filtres.enseignantId });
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
      const enseignantConcerne = seance.emploiDuTemps.enseignantId === appelant.utilisateurId;
      if (appelant.roles.includes("enseignant") && !enseignantConcerne) throw new InterditException();
      if (appelant.roles.includes("etudiant") && (await this.classeActuelleDe(appelant.utilisateurId as string)) !== seance.emploiDuTemps.classeId) {
        throw new InterditException();
      }
    }
    return this.seanceVues.une(seance);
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
}
