import { Module } from "@nestjs/common";
import { TypeOrmModule } from "@nestjs/typeorm";
import { IdentityModule } from "../identity/identity.module.js";
import { AuthModule } from "../auth/auth.module.js";
import { DepartementEntity } from "./entities/departement.entity.js";
import { ClasseEntity } from "./entities/classe.entity.js";
import { UeEntity } from "./entities/ue.entity.js";
import { UniteEnseignementEntity } from "./entities/unite-enseignement.entity.js";
import { ChapitreEntity } from "./entities/chapitre.entity.js";
import { SalleEntity } from "./entities/salle.entity.js";
import { AnneeAcademiqueEntity } from "./entities/annee-academique.entity.js";
import { SemestreEntity } from "./entities/semestre.entity.js";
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
 * (structure)/10/11/12/13/32 - structure académique, créneaux, séances, charge enseignants.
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
      DepartementEntity,
      ClasseEntity,
      UeEntity,
      UniteEnseignementEntity,
      ChapitreEntity,
      SalleEntity,
      AnneeAcademiqueEntity,
      SemestreEntity,
      EmploiDuTempsEntity,
      SeanceEntity,
      EvenementAcademiqueEntity,
      InscriptionEntity,
      PresenceEntity,
      FicheDeCoursEntity,
    ]),
  ],
  controllers: [ReferentielController, StructureController, ClassesSallesController, CreneauxController, SemestresController, SeancesController, ChargeController, EvenementsAcademiquesController, AffectationsController],
  providers: [ReferentielService, StructureService, CreneauxService, SeancesService, ChargeService, SeanceVueService, EvenementsAcademiquesService, AffectationsService],
  exports: [TypeOrmModule, SeancesService, CreneauxService, SeanceVueService],
})
export class PlanificationModule {}
