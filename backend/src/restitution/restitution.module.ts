import { Module } from "@nestjs/common";
import { TypeOrmModule } from "@nestjs/typeorm";
import { IdentityModule } from "../identity/identity.module.js";
import { EmploiDuTempsEntity } from "../planification/entities/emploi-du-temps.entity.js";
import { SeanceEntity } from "../planification/entities/seance.entity.js";
import { PresenceEntity } from "../pointage/entities/presence.entity.js";
import { FicheDeCoursEntity } from "../suivi/entities/fiche-de-cours.entity.js";
import { UeEntity } from "../planification/entities/ue.entity.js";
import { ChapitreEntity } from "../planification/entities/chapitre.entity.js";
import { AnneeAcademiqueEntity } from "../planification/entities/annee-academique.entity.js";
import { BureauDeClasseEntity } from "../dossier/entities/bureau-de-classe.entity.js";
import { DossierModule } from "../dossier/dossier.module.js";
import { PlanificationModule } from "../planification/planification.module.js";
import { TableauDeBordService } from "./services/tableau-de-bord.service.js";
import { AssiduiteService } from "./services/assiduite.service.js";
import { NotificationsService } from "./services/notifications.service.js";
import { ExportService } from "./services/export.service.js";
import { SuiviService } from "../suivi/services/suivi.service.js";
import { ModeleLangageService } from "../suivi/modele-langage.service.js";
import { RestitutionController } from "./restitution.controller.js";

/** CU15, CU22, CU24 - tableau de bord, assiduité, notifications, export. Réutilise `SuiviService` (progression/
 * avancement) directement plutôt que de le dupliquer. */
@Module({
  imports: [
    IdentityModule,
    DossierModule,
    PlanificationModule,
    TypeOrmModule.forFeature([EmploiDuTempsEntity, SeanceEntity, PresenceEntity, FicheDeCoursEntity, UeEntity, ChapitreEntity, AnneeAcademiqueEntity, BureauDeClasseEntity]),
  ],
  controllers: [RestitutionController],
  providers: [TableauDeBordService, AssiduiteService, NotificationsService, ExportService, SuiviService, ModeleLangageService],
})
export class RestitutionModule {}
