import { Module } from "@nestjs/common";
import { TypeOrmModule } from "@nestjs/typeorm";
import { IdentityModule } from "../identity/identity.module.js";
import { PlanificationModule } from "../planification/planification.module.js";
import { SmsModule } from "../auth/services/sms/sms.module.js";
import { StorageModule } from "../storage/storage.module.js";
import { InscriptionEntity } from "./entities/inscription.entity.js";
import { BureauDeClasseEntity } from "./entities/bureau-de-classe.entity.js";
import { EnvoiSmsEntity } from "../auth/entities/envoi-sms.entity.js";
import { InscriptionsService } from "./services/inscriptions.service.js";
import { BureauService } from "./services/bureau.service.js";
import { EtudiantsService } from "./services/etudiants.service.js";
import { ImportInscriptionsService } from "./services/import-inscriptions.service.js";
import { ImportInscriptionsController } from "./import-inscriptions.controller.js";
import { SequenceService } from "../common/services/sequence.service.js";
import { InscriptionsController } from "./inscriptions.controller.js";
import { BureauxController } from "./bureaux.controller.js";
import { EtudiantsController } from "./etudiants.controller.js";

/**
 * Module Dossier (CU9/CU15/CU31). Importe `PlanificationModule` pour réutiliser `SeanceVueService` (CU31,
 * dossier d'assiduité) ainsi que les repositories Classe/Année/Séance qu'il exporte déjà - jamais l'inverse
 * (voir le commentaire de `PlanificationModule` sur l'évitement du cycle d'imports).
 */
@Module({
  imports: [IdentityModule, PlanificationModule, SmsModule, StorageModule, TypeOrmModule.forFeature([InscriptionEntity, BureauDeClasseEntity, EnvoiSmsEntity])],
  controllers: [InscriptionsController, ImportInscriptionsController, BureauxController, EtudiantsController],
  providers: [InscriptionsService, BureauService, EtudiantsService, ImportInscriptionsService, SequenceService],
  exports: [InscriptionsService, BureauService, TypeOrmModule],
})
export class DossierModule {}
