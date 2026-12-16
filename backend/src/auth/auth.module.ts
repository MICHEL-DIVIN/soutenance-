import { Module } from "@nestjs/common";
import { APP_GUARD } from "@nestjs/core";
import { TypeOrmModule } from "@nestjs/typeorm";
import { IdentityModule } from "../identity/identity.module.js";
import { SessionEntity } from "./entities/session.entity.js";
import { CodeVerificationEntity } from "./entities/code-verification.entity.js";
import { AppareilConnuEntity } from "./entities/appareil-connu.entity.js";
import { SequenceEntity } from "../common/entities/sequence.entity.js";
import { SequenceService } from "../common/services/sequence.service.js";
import { SmsModule } from "./services/sms/sms.module.js";
import { SessionService } from "./services/session.service.js";
import { OtpService } from "./services/otp.service.js";
import { AuthService } from "./services/auth.service.js";
import { ComptesService } from "./services/comptes.service.js";
import { SessionAuthGuard } from "./guards/session-auth.guard.js";
import { MustChangePasswordGuard } from "./guards/must-change-password.guard.js";
import { RolesGuard } from "./guards/roles.guard.js";
import { AuthController } from "./auth.controller.js";
import { EnseignantsController } from "./enseignants.controller.js";
import { ComptesEtudiantsController } from "./comptes-etudiants.controller.js";
import { AdministrationController } from "./administration.controller.js";
import { AdministrationService } from "./services/administration.service.js";

/**
 * Socle authentification/session/comptes (Phase 1 - CU1, 21, 24, 25, 26, 34, 35 ; super administrateur CU40 à 43). Les trois guards globaux
 * sont enregistrés ici, dans l'ordre attendu par le plan de sécurité : `SessionAuthGuard` (résout la session)
 * → `MustChangePasswordGuard` (CU25 exception 2) → `RolesGuard` (RBAC). `ThrottlerGuard`, déjà global depuis
 * `AppModule`, s'exécute avant ceux-ci.
 */
@Module({
  imports: [IdentityModule, SmsModule, TypeOrmModule.forFeature([SessionEntity, CodeVerificationEntity, SequenceEntity, AppareilConnuEntity])],
  controllers: [AuthController, EnseignantsController, ComptesEtudiantsController, AdministrationController],
  providers: [
    SequenceService,
    SessionService,
    OtpService,
    AuthService,
    ComptesService,
    AdministrationService,
    SessionAuthGuard,
    MustChangePasswordGuard,
    RolesGuard,
    { provide: APP_GUARD, useExisting: SessionAuthGuard },
    { provide: APP_GUARD, useExisting: MustChangePasswordGuard },
    { provide: APP_GUARD, useExisting: RolesGuard },
  ],
  exports: [TypeOrmModule, IdentityModule, SessionService],
})
export class AuthModule {}
