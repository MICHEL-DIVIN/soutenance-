import { Injectable } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { Repository } from "typeorm";
import { DepartementEntity } from "../entities/departement.entity.js";
import { ClasseEntity } from "../entities/classe.entity.js";
import { UeEntity } from "../entities/ue.entity.js";
import { UniteEnseignementEntity } from "../entities/unite-enseignement.entity.js";
import { ChapitreEntity } from "../entities/chapitre.entity.js";
import { SalleEntity } from "../entities/salle.entity.js";
import { AnneeAcademiqueEntity } from "../entities/annee-academique.entity.js";
import { SemestreEntity } from "../entities/semestre.entity.js";
import { EvenementAcademiqueEntity } from "../entities/evenement-academique.entity.js";
import { EnseignantEntity } from "../../identity/entities/enseignant.entity.js";
import { periodeCourante, periodeCouranteOuProchaine } from "../regles.js";
import { aujourdhui as dateDuJour } from "../../common/util/dates.js";

/** Porte `Referentiel` de `lib/api-types.ts` - tout ce dont les clients ont besoin pour peupler leurs listes
 * déroulantes en une seule requête, mis en cache côté client. */
@Injectable()
export class ReferentielService {
  constructor(
    @InjectRepository(AnneeAcademiqueEntity) private readonly annees: Repository<AnneeAcademiqueEntity>,
    @InjectRepository(SemestreEntity) private readonly semestres: Repository<SemestreEntity>,
    @InjectRepository(DepartementEntity) private readonly departements: Repository<DepartementEntity>,
    @InjectRepository(ClasseEntity) private readonly classes: Repository<ClasseEntity>,
    @InjectRepository(UeEntity) private readonly ues: Repository<UeEntity>,
    @InjectRepository(UniteEnseignementEntity) private readonly unites: Repository<UniteEnseignementEntity>,
    @InjectRepository(ChapitreEntity) private readonly chapitres: Repository<ChapitreEntity>,
    @InjectRepository(SalleEntity) private readonly salles: Repository<SalleEntity>,
    @InjectRepository(EnseignantEntity) private readonly enseignants: Repository<EnseignantEntity>,
    @InjectRepository(EvenementAcademiqueEntity) private readonly evenementsAcademiques: Repository<EvenementAcademiqueEntity>,
  ) {}

  async obtenir() {
    const maintenant = dateDuJour();
    const [annees, semestres, departements, classes, unites, ues, chapitres, salles, enseignants, evenementsAcademiques] = await Promise.all([
      this.annees.find({ order: { dateDebut: "DESC" } }),
      this.semestres.find({ order: { dateDebut: "DESC" } }),
      this.departements.find({ order: { nom: "ASC" } }),
      this.classes.find({ order: { nom: "ASC" } }),
      this.unites.find({ order: { nom: "ASC" } }),
      this.ues.find({ order: { code: "ASC" } }),
      this.chapitres.find({ order: { ordre: "ASC" } }),
      this.salles.find({ order: { nom: "ASC" } }),
      // Tri en mémoire : `nom` est chiffré au repos sur UtilisateurEntity, pas de ORDER BY SQL possible dessus.
      this.enseignants.find().then((l) => l.sort((a, b) => a.nom.localeCompare(b.nom))),
      this.evenementsAcademiques.find({ order: { dateDebut: "ASC" } }),
    ]);

    return {
      annees,
      semestres,
      departements,
      classes,
      unites,
      ues,
      chapitres,
      salles,
      enseignants: enseignants.map((e) => ({ id: e.id, nom: e.nom, prenom: e.prenom, specialite: e.specialite, departementId: e.departementId ?? null })),
      evenementsAcademiques,
      anneeCouranteId: periodeCourante(annees, maintenant)?.id ?? null,
      semestreCourantId: periodeCouranteOuProchaine(semestres, maintenant)?.id ?? null,
      aujourdhui: maintenant,
    };
  }
}
