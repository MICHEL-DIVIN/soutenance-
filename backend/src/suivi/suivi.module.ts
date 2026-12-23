import { Module } from "@nestjs/common";
import { TypeOrmModule } from "@nestjs/typeorm";
import { IdentityModule } from "../identity/identity.module.js";
import { DossierModule } from "../dossier/dossier.module.js";
import { PlanificationModule } from "../planification/planification.module.js";
import { FicheDeCoursEntity } from "./entities/fiche-de-cours.entity.js";
import { SeanceEntity } from "../planification/entities/seance.entity.js";
import { ContenuNotionnelEntity } from "../planification/entities/contenu-notionnel.entity.js";
import { UeEntity } from "../planification/entities/ue.entity.js";
import { AnneeAcademiqueEntity } from "../planification/entities/annee-academique.entity.js";
import { EmploiDuTempsEntity } from "../planification/entities/emploi-du-temps.entity.js";
import { SuiviService } from "./services/suivi.service.js";
import { ModeleLangageService } from "./modele-langage.service.js";
import { SuiviController } from "./suivi.controller.js";
import { ContenusService } from "./services/contenus.service.js";
import { ContenusController } from "./contenus.controller.js";

/** CU2, CU3, CU6, CU21, CU23, CU25 - contenus notionnels des ECUE, fiches de cours, signature, progression, cahier de
 * texte, avancement des programmes, assistant d'avancement. */
@Module({
  imports: [
    IdentityModule,
    DossierModule,
    PlanificationModule,
    TypeOrmModule.forFeature([FicheDeCoursEntity, SeanceEntity, ContenuNotionnelEntity, UeEntity, AnneeAcademiqueEntity, EmploiDuTempsEntity]),
  ],
  controllers: [SuiviController, ContenusController],
  providers: [SuiviService, ModeleLangageService, ContenusService],
  exports: [ContenusService],
})
export class SuiviModule {}
