import { Injectable } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { DataSource, Repository } from "typeorm";
import { EmploiDuTempsEntity } from "../entities/emploi-du-temps.entity.js";
import { AnneeAcademiqueEntity } from "../entities/annee-academique.entity.js";
import { InscriptionEntity } from "../../dossier/entities/inscription.entity.js";
import { genererId } from "../../common/util/id-generator.js";
import { avecContrainteFk } from "../../common/util/avec-contrainte-fk.js";
import { ConflitException, IntrouvableException } from "../../common/exceptions/domain-exception.js";
import { chevauche, periodeCourante } from "../regles.js";
import type { CreerCreneauDto, ModifierCreneauDto } from "../dto/creneau.dto.js";
import { creneauVue, RELATIONS_CRENEAU_VUE } from "./creneau-vue.js";
import type { ContexteAppelant } from "./seances.service.js";

const JOURS_ORDRE = ["lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi"];

type ChampsCreneau = { heureDebut: string; heureFin: string; jour: string; semestreId: string; enseignantId: string; salleId: string; classeId: string };

/**
 * CU11 : un créneau ne peut chevaucher un autre créneau du MÊME semestre et du MÊME jour partageant
 * l'enseignant, la salle ou la classe (CU10/CU12/CU13). Vérification + insertion dans la même transaction,
 * sérialisées par un verrou consultatif Postgres sur `(semestreId, jour)` — sans lui, deux créations
 * concurrentes pourraient toutes deux lire "pas de conflit" avant que l'une des deux ne committe (exactement
 * la race qu'un simple `SELECT` puis `INSERT` laisserait passer).
 */
@Injectable()
export class CreneauxService {
  constructor(
    @InjectRepository(EmploiDuTempsEntity) private readonly creneaux: Repository<EmploiDuTempsEntity>,
    @InjectRepository(AnneeAcademiqueEntity) private readonly annees: Repository<AnneeAcademiqueEntity>,
    @InjectRepository(InscriptionEntity) private readonly inscriptions: Repository<InscriptionEntity>,
    private readonly dataSource: DataSource,
  ) {}

  private async classeActuelleDe(etudiantId: string): Promise<string | null> {
    const annee = periodeCourante(await this.annees.find(), new Date().toISOString().slice(0, 10));
    if (!annee) return null;
    const inscription = await this.inscriptions.findOne({ where: { etudiantId, anneeId: annee.id } });
    return inscription && (inscription.statut === "actif" || inscription.statut === "redoublant") ? inscription.classeId : null;
  }

  /** CU11 : un créneau au brouillon n'est visible ni des étudiants ni des enseignants. */
  async lister(filtres: { semestreId?: string; classeId?: string } = {}, appelant: ContexteAppelant) {
    const qb = this.creneaux
      .createQueryBuilder("edt")
      .leftJoinAndSelect("edt.ue", "ue")
      .leftJoinAndSelect("edt.classe", "classe")
      .leftJoinAndSelect("edt.salle", "salle")
      .leftJoinAndSelect("edt.enseignant", "enseignant")
      .where("1=1");
    if (filtres.semestreId) qb.andWhere("edt.semestreId = :semestreId", { semestreId: filtres.semestreId });
    if (filtres.classeId) qb.andWhere("edt.classeId = :classeId", { classeId: filtres.classeId });

    const personnel = appelant.roles.includes("direction") || appelant.roles.includes("scolarite");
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
      await manager.query("SELECT pg_advisory_xact_lock(hashtext($1))", [`${dto.semestreId}|${dto.jour}`]);
      await this.verifierAbsenceConflit(manager.getRepository(EmploiDuTempsEntity), dto, null);
      const creneau = manager.getRepository(EmploiDuTempsEntity).create(Object.assign({ id: genererId("edt"), statut: "brouillon" as const }, dto));
      return manager.getRepository(EmploiDuTempsEntity).save(creneau);
    });
    return creneauVue(await this.avecRelations(cree.id));
  }

  async modifier(id: string, dto: ModifierCreneauDto) {
    await this.dataSource.transaction(async (manager) => {
      const repo = manager.getRepository(EmploiDuTempsEntity);
      const existant = await repo.findOne({ where: { id } });
      if (!existant) throw new IntrouvableException("Créneau introuvable.");
      const futur: ChampsCreneau = Object.assign({}, existant, dto);
      await manager.query("SELECT pg_advisory_xact_lock(hashtext($1))", [`${futur.semestreId}|${futur.jour}`]);
      await this.verifierAbsenceConflit(repo, futur, id);
      Object.assign(existant, dto);
      await repo.save(existant);
    });
    return creneauVue(await this.avecRelations(id));
  }

  async supprimer(id: string): Promise<void> {
    const existant = await this.creneaux.findOne({ where: { id } });
    if (!existant) throw new IntrouvableException("Créneau introuvable.");
    await avecContrainteFk(() => this.creneaux.delete({ id }), "Ce créneau a déjà des séances matérialisées.");
  }

  private async verifierAbsenceConflit(repo: Repository<EmploiDuTempsEntity>, champs: ChampsCreneau, idAExclure: string | null): Promise<void> {
    const candidats = await repo
      .createQueryBuilder("c")
      .where("c.semestreId = :semestreId", { semestreId: champs.semestreId })
      .andWhere("c.jour = :jour", { jour: champs.jour })
      .andWhere(idAExclure ? "c.id != :id" : "1=1", idAExclure ? { id: idAExclure } : {})
      .getMany();

    for (const c of candidats) {
      if (!chevauche(champs, c)) continue;
      if (c.enseignantId === champs.enseignantId) throw new ConflitException("Cet enseignant a déjà un créneau sur ce jour à cette heure.");
      if (c.salleId === champs.salleId) throw new ConflitException("Cette salle est déjà occupée sur ce jour à cette heure.");
      if (c.classeId === champs.classeId) throw new ConflitException("Cette classe a déjà un créneau sur ce jour à cette heure.");
    }
  }
}
