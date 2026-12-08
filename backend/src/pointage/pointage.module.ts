import { Module } from "@nestjs/common";
import { TypeOrmModule } from "@nestjs/typeorm";
import { IdentityModule } from "../identity/identity.module.js";
import { AuthModule } from "../auth/auth.module.js";
import { DossierModule } from "../dossier/dossier.module.js";
import { PlanificationModule } from "../planification/planification.module.js";
import { SmsModule } from "../auth/services/sms/sms.module.js";
import { StorageModule } from "../storage/storage.module.js";
import { SeanceEntity } from "../planification/entities/seance.entity.js";
import { PresenceEntity } from "./entities/presence.entity.js";
import { PieceJustificatifEntity } from "./entities/piece-justificatif.entity.js";
import { PointageService } from "./services/pointage.service.js";
import { JustificatifsService } from "./services/justificatifs.service.js";
import { PointageSeancesController } from "./pointage-seances.controller.js";
import { ScanController } from "./scan.controller.js";
import { PresencesController } from "./presences.controller.js";
import { JustificatifsController, FichiersController } from "./justificatifs.controller.js";

/** CU6/16/17/18/19/20/23/28 - le module le plus sensible du plan de migration (QR, géofencing, appareil). */
@Module({
  imports: [IdentityModule, AuthModule, DossierModule, PlanificationModule, SmsModule, StorageModule, TypeOrmModule.forFeature([SeanceEntity, PresenceEntity, PieceJustificatifEntity])],
  controllers: [PointageSeancesController, ScanController, PresencesController, JustificatifsController, FichiersController],
  providers: [PointageService, JustificatifsService],
  exports: [PointageService, TypeOrmModule],
})
export class PointageModule {}
