import { ContenuNotionnelEntity } from "./entities/contenu-notionnel.entity.js";
import { Module } from "@nestjs/common";
import { TypeOrmModule } from "@nestjs/typeorm";
import { IdentityModule } from "../identity/identity.module.js";
import { AuthModule } from "../auth/auth.module.js";
import { CycleEntity } from "./entities/cycle.entity.js";
import { FiliereEntity } from "./entities/filiere.entity.js";
import { ParcoursEntity } from "./entities/parcours.entity.js";
import { ParcoursNiveauEntity } from "./entities/parcours-niveau.entity.js";
import { NiveauEntity } from "./entities/niveau.entity.js";
import { SemestreEntity } from "./entities/semestre.entity.js";
import { SemestreAnneeEntity } from "./entities/semestre-annee.entity.js";
import { ClasseEntity } from "./entities/classe.entity.js";
import { UeEntity } from "./entities/ue.entity.js";
import { UniteEnseignementEntity } from "./entities/unite-enseignement.entity.js";
import { SalleEntity } from "./entities/salle.entity.js";
import { AnneeAcademiqueEntity } from "./entities/annee-academique.entity.js";
import { EmploiDuTempsEntity } from "./entities/emploi-du-temps.entity.js";
import { SeanceEntity } from "./entities/seance.entity.js";
import { EvenementAcademiqueEntity } from "./entities/evenement-academique.entity.js";
import { InscriptionEntity } from "../dossier/entities/inscription.entity.js";
import { PresenceEntity } from "../pointage/entities/presence.entity.js";
import { FicheDeCoursEntity } from "../suivi/entities/fiche-de-cours.entity.js";
import { ReferentielService } from "./services/referentiel.service.js";
import { StructureService } from "./services/structure.service.js";
import { CreneauxService } from "./services/creneaux.service.js";
import { SeancesService } from "./services/seances.service.js";
import { ChargeService } from "./services/charge.service.js";
import { SeanceVueService } from "./services/seance-vue.service.js";
import { PublicationService } from "./services/publication.service.js";
import { EvenementsAcademiquesService } from "./services/evenements-academiques.service.js";
import { ReferentielController } from "./referentiel.controller.js";
import { StructureController } from "./structure.controller.js";
import { ClassesSallesController } from "./classes-salles.controller.js";
import { CreneauxController } from "./creneaux.controller.js";
import { SemestresController } from "./semestres.controller.js";
import { SeancesController } from "./seances.controller.js";
import { ChargeController } from "./charge.controller.js";
import { EvenementsAcademiquesController } from "./evenements-academiques.controller.js";
import { AffectationsController } from "./affectations.controller.js";
import { AffectationsService } from "./services/affectations.service.js";

/**
 * Structure académique LMD (cycles, filières, parcours, niveaux, semestres, UE, ECUE, classes, salles, années et leurs
 * semestres datés), créneaux, publication et séances, charge des enseignants.
 *
 * Enregistre aussi `InscriptionEntity`/`PresenceEntity`/`FicheDeCoursEntity` (possédées par les modules
 * Dossier/Pointage/Suivi) : `SeanceVueService` en a besoin pour construire `SeanceVue` (effectif inscrit,
 * comptage de présences, fiche associée) sans dépendre de ces modules eux-mêmes, ce qui éviterait un cycle
 * d'imports (Dossier/Pointage/Suivi importent déjà `PlanificationModule` pour réutiliser ce service).
 */
@Module({
  imports: [
    IdentityModule,
    AuthModule,
    TypeOrmModule.forFeature([
      CycleEntity,
      FiliereEntity,
      ParcoursEntity,
      ParcoursNiveauEntity,
      NiveauEntity,
      SemestreEntity,
      SemestreAnneeEntity,
      ClasseEntity,
      UeEntity,
      UniteEnseignementEntity,
      SalleEntity,
      AnneeAcademiqueEntity,
      EmploiDuTempsEntity,
      SeanceEntity,
      EvenementAcademiqueEntity,
      InscriptionEntity,
      PresenceEntity,
      FicheDeCoursEntity,
      ContenuNotionnelEntity,
    ]),
  ],
  controllers: [ReferentielController, StructureController, ClassesSallesController, CreneauxController, SemestresController, SeancesController, ChargeController, EvenementsAcademiquesController, AffectationsController],
  providers: [ReferentielService, StructureService, CreneauxService, SeancesService, ChargeService, SeanceVueService, PublicationService, EvenementsAcademiquesService, AffectationsService],
  exports: [TypeOrmModule, SeancesService, CreneauxService, SeanceVueService, PublicationService],
})
export class PlanificationModule {}
