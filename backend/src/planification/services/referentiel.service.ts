import { Injectable } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { Repository } from "typeorm";
import { CycleEntity } from "../entities/cycle.entity.js";
import { FiliereEntity } from "../entities/filiere.entity.js";
import { ParcoursEntity } from "../entities/parcours.entity.js";
import { ParcoursNiveauEntity } from "../entities/parcours-niveau.entity.js";
import { NiveauEntity } from "../entities/niveau.entity.js";
import { SemestreEntity } from "../entities/semestre.entity.js";
import { SemestreAnneeEntity } from "../entities/semestre-annee.entity.js";
import { ClasseEntity } from "../entities/classe.entity.js";
import { UeEntity } from "../entities/ue.entity.js";
import { UniteEnseignementEntity } from "../entities/unite-enseignement.entity.js";
import { SalleEntity } from "../entities/salle.entity.js";
import { AnneeAcademiqueEntity } from "../entities/annee-academique.entity.js";
import { EvenementAcademiqueEntity } from "../entities/evenement-academique.entity.js";
import { EnseignantEntity } from "../../identity/entities/enseignant.entity.js";
import { periodeCourante } from "../regles.js";
import { aujourdhui as dateDuJour } from "../../common/util/dates.js";
import { semestreAnneeVue } from "./semestres-annee.js";
import { ContenuNotionnelEntity } from "../entities/contenu-notionnel.entity.js";
import { listerContenusNotionnels } from "../../suivi/services/contenus.service.js";

/** Porte `Referentiel` de `lib/api-types.ts` - tout ce dont les clients ont besoin pour peupler leurs listes
 * déroulantes en une seule requête, mis en cache côté client. Structure LMD : cycles → filières → parcours (niveaux
 * couverts) ; catalogue des niveaux et des semestres ; années avec leurs semestres datés ; UE (parcours, année,
 * semestre) → ECUE. */
@Injectable()
export class ReferentielService {
  constructor(
    @InjectRepository(CycleEntity) private readonly cycles: Repository<CycleEntity>,
    @InjectRepository(FiliereEntity) private readonly filieres: Repository<FiliereEntity>,
    @InjectRepository(ParcoursEntity) private readonly parcours: Repository<ParcoursEntity>,
    @InjectRepository(ParcoursNiveauEntity) private readonly parcoursNiveaux: Repository<ParcoursNiveauEntity>,
    @InjectRepository(NiveauEntity) private readonly niveaux: Repository<NiveauEntity>,
    @InjectRepository(SemestreEntity) private readonly semestres: Repository<SemestreEntity>,
    @InjectRepository(SemestreAnneeEntity) private readonly semestresAnnees: Repository<SemestreAnneeEntity>,
    @InjectRepository(AnneeAcademiqueEntity) private readonly annees: Repository<AnneeAcademiqueEntity>,
    @InjectRepository(ClasseEntity) private readonly classes: Repository<ClasseEntity>,
    @InjectRepository(UeEntity) private readonly ues: Repository<UeEntity>,
    @InjectRepository(UniteEnseignementEntity) private readonly unites: Repository<UniteEnseignementEntity>,
    @InjectRepository(SalleEntity) private readonly salles: Repository<SalleEntity>,
    @InjectRepository(EnseignantEntity) private readonly enseignants: Repository<EnseignantEntity>,
    @InjectRepository(EvenementAcademiqueEntity) private readonly evenementsAcademiques: Repository<EvenementAcademiqueEntity>,
    @InjectRepository(ContenuNotionnelEntity) private readonly contenus: Repository<ContenuNotionnelEntity>,
  ) {}

  async obtenir() {
    const maintenant = dateDuJour();
    const [cycles, filieres, parcours, couvertures, niveaux, semestres, semestresAnnees, annees, classes, unites, ues, salles, enseignants, evenementsAcademiques, contenus] = await Promise.all([
      this.cycles.find({ order: { nom: "ASC" } }),
      this.filieres.find({ order: { nom: "ASC" } }),
      this.parcours.find({ order: { nom: "ASC" } }),
      this.parcoursNiveaux.find(),
      this.niveaux.find({ order: { ordre: "ASC" } }),
      this.semestres.find({ order: { numero: "ASC" } }),
      this.semestresAnnees.find({ order: { dateDebut: "ASC" } }),
      this.annees.find({ order: { dateDebut: "DESC" } }),
      this.classes.find({ order: { nom: "ASC" } }),
      this.unites.find({ order: { code: "ASC" } }),
      this.ues.find({ order: { code: "ASC" } }),
      this.salles.find({ order: { nom: "ASC" } }),
      // Tri en mémoire : `nom` est chiffré au repos sur UtilisateurEntity, pas de ORDER BY SQL possible dessus.
      this.enseignants.find().then((l) => l.sort((a, b) => a.nom.localeCompare(b.nom))),
      this.evenementsAcademiques.find({ order: { dateDebut: "ASC" } }),
      listerContenusNotionnels(this.contenus),
    ]);

    const catalogue = new Map(semestres.map((s) => [s.id, s]));
    const vuesSemestresAnnees = semestresAnnees.map((s) => semestreAnneeVue(s, catalogue)).sort((a, b) => (a.numero ?? 0) - (b.numero ?? 0));
    // Semestres en cours aujourd'hui (licence et master se déroulent en même temps) ; à défaut, les prochains à venir.
    const enCours = vuesSemestresAnnees.filter((s) => s.dateDebut <= maintenant && maintenant <= s.dateFin);
    const prochainDebut = vuesSemestresAnnees.filter((s) => s.dateDebut > maintenant).map((s) => s.dateDebut).sort()[0];
    const courants = enCours.length ? enCours : vuesSemestresAnnees.filter((s) => s.dateDebut === prochainDebut);

    return {
      cycles,
      filieres,
      parcours: parcours.map((p) => ({ ...p, niveauIds: couvertures.filter((c) => c.parcoursId === p.id).map((c) => c.niveauId) })),
      niveaux,
      semestres: semestres.map((s) => ({ id: s.id, numero: s.numero, type: s.type, niveauId: s.niveauId })),
      annees: annees.map((a) => ({ ...a, semestres: vuesSemestresAnnees.filter((s) => s.anneeId === a.id) })),
      unites,
      ues,
      contenus,
      classes,
      salles,
      enseignants: enseignants.map((e) => ({ id: e.id, nom: e.nom, prenom: e.prenom, specialite: e.specialite })),
      evenementsAcademiques,
      anneeCouranteId: periodeCourante(annees, maintenant)?.id ?? null,
      /** Semestre d'année (`semestres_annees.id`) en cours, ou à défaut le prochain ; le premier par numéro s'il y en a plusieurs. */
      semestreCourantId: courants[0]?.id ?? null,
      /** Tous les semestres d'année en cours (ou, à défaut, ceux qui commencent les prochains). */
      semestresCourantsIds: courants.map((s) => s.id),
      aujourdhui: maintenant,
    };
  }
}
