import { Module } from "@nestjs/common";
import { APP_GUARD } from "@nestjs/core";
import { ConfigModule } from "@nestjs/config";
import { ThrottlerGuard, ThrottlerModule } from "@nestjs/throttler";
import { ScheduleModule } from "@nestjs/schedule";
import { validate } from "./config/env.validation.js";
import { DatabaseModule } from "./database/database.module.js";
import { HealthModule } from "./health/health.module.js";
import { AuthModule } from "./auth/auth.module.js";
import { PushModule } from "./push/push.module.js";
import { PlanificationModule } from "./planification/planification.module.js";
import { DossierModule } from "./dossier/dossier.module.js";
import { PointageModule } from "./pointage/pointage.module.js";
import { SchedulerModule } from "./scheduler/scheduler.module.js";
import { SuiviModule } from "./suivi/suivi.module.js";
import { RestitutionModule } from "./restitution/restitution.module.js";
import { SystemeModule } from "./systeme/systeme.module.js";

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, validate }),
    // Limite par défaut, prudente et globale ; des limites plus strictes sont posées route par route
    // (connexion, mot de passe oublié, confirmation OTP) à partir de la Phase 1, qui n'a aucune protection
    // anti-bruteforce aujourd'hui côté Next.js.
    ThrottlerModule.forRoot([{ name: "default", ttl: 60_000, limit: 120 }]),
    ScheduleModule.forRoot(),
    DatabaseModule,
    HealthModule,
    SystemeModule,
    // AVANT AuthModule : Express essaie les routes dans l'ordre d'enregistrement, et `GET /enseignants/charge`
    // (PlanificationModule) doit passer avant `GET /enseignants/:id` (AuthModule), sinon « charge » est pris pour
    // un identifiant d'enseignant (404). Les gardes globaux, eux, ne dépendent pas de cet ordre.
    PlanificationModule,
    AuthModule,
    PushModule,
    DossierModule,
    PointageModule,
    SchedulerModule,
    SuiviModule,
    RestitutionModule,
  ],
  providers: [{ provide: APP_GUARD, useClass: ThrottlerGuard }],
})
export class AppModule {}
