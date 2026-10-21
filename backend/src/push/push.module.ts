import { Global, Module } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { TypeOrmModule } from "@nestjs/typeorm";
import type { EnvVariables } from "../config/env.validation.js";
import { JetonPushEntity } from "./entities/jeton-push.entity.js";
import { PushService, TRANSPORT_PUSH, TransportExpo } from "./push.service.js";
import { AvisPushService } from "./avis-push.service.js";
import { PushController } from "./push.controller.js";
import { SeanceEntity } from "../planification/entities/seance.entity.js";
import { SalleEntity } from "../planification/entities/salle.entity.js";
import { InscriptionEntity } from "../dossier/entities/inscription.entity.js";
import { PresenceEntity } from "../pointage/entities/presence.entity.js";
import { FicheDeCoursEntity } from "../suivi/entities/fiche-de-cours.entity.js";

/** Notifications push (Expo Push). Global : les modules métier injectent `AvisPushService` sans l'importer. */
@Global()
@Module({
  imports: [TypeOrmModule.forFeature([JetonPushEntity, SeanceEntity, SalleEntity, InscriptionEntity, PresenceEntity, FicheDeCoursEntity])],
  controllers: [PushController],
  providers: [
    PushService,
    AvisPushService,
    {
      provide: TRANSPORT_PUSH,
      inject: [ConfigService],
      useFactory: (config: ConfigService<EnvVariables, true>) => new TransportExpo(config.get("EXPO_ACCESS_TOKEN", { infer: true })),
    },
  ],
  exports: [PushService, AvisPushService],
})
export class PushModule {}
