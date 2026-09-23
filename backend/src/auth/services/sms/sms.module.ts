import { Module } from "@nestjs/common";
import { ConfigModule, ConfigService } from "@nestjs/config";
import { TypeOrmModule } from "@nestjs/typeorm";
import type { EnvVariables } from "../../../config/env.validation.js";
import { EnvoiSmsEntity } from "../../entities/envoi-sms.entity.js";
import { TwilioProvider } from "./twilio.provider.js";
import { AfricasTalkingProvider } from "./africas-talking.provider.js";
import { SMS_PROVIDER, type SmsProvider } from "./sms-provider.interface.js";
import { SmsGatewayService } from "./sms-gateway.service.js";

@Module({
  imports: [ConfigModule, TypeOrmModule.forFeature([EnvoiSmsEntity])],
  providers: [
    TwilioProvider,
    AfricasTalkingProvider,
    {
      provide: SMS_PROVIDER,
      useFactory: (config: ConfigService<EnvVariables, true>, twilio: TwilioProvider, africasTalking: AfricasTalkingProvider): SmsProvider | null => {
        const fournisseur = config.get("CIRAS_SMS_FOURNISSEUR", { infer: true });
        if (fournisseur === "twilio") return twilio;
        if (fournisseur === "africastalking") return africasTalking;
        return null;
      },
      inject: [ConfigService, TwilioProvider, AfricasTalkingProvider],
    },
    SmsGatewayService,
  ],
  exports: [SmsGatewayService],
})
export class SmsModule {}
