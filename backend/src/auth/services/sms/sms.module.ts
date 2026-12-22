import { Module } from "@nestjs/common";
import { ConfigModule, ConfigService } from "@nestjs/config";
import { TypeOrmModule } from "@nestjs/typeorm";
import type { EnvVariables } from "../../../config/env.validation.js";
import { EnvoiSmsEntity } from "../../entities/envoi-sms.entity.js";
import { TwilioProvider } from "./twilio.provider.js";
import { AfricasTalkingProvider } from "./africas-talking.provider.js";
import { D7Provider } from "./d7.provider.js";
import { GesflowProvider } from "./gesflow.provider.js";
import { SMS_PROVIDER, type SmsProvider } from "./sms-provider.interface.js";
import { SmsGatewayService } from "./sms-gateway.service.js";

@Module({
  imports: [ConfigModule, TypeOrmModule.forFeature([EnvoiSmsEntity])],
  providers: [
    TwilioProvider,
    AfricasTalkingProvider,
    D7Provider,
    GesflowProvider,
    {
      provide: SMS_PROVIDER,
      useFactory: (config: ConfigService<EnvVariables, true>, twilio: TwilioProvider, africasTalking: AfricasTalkingProvider, d7: D7Provider, gesflow: GesflowProvider): SmsProvider | null => {
        const fournisseur = config.get("CIRAS_SMS_FOURNISSEUR", { infer: true });
        if (fournisseur === "twilio") return twilio;
        if (fournisseur === "africastalking") return africasTalking;
        if (fournisseur === "d7") return d7;
        if (fournisseur === "gesflow") return gesflow;
        return null;
      },
      inject: [ConfigService, TwilioProvider, AfricasTalkingProvider, D7Provider, GesflowProvider],
    },
    SmsGatewayService,
  ],
  exports: [SmsGatewayService],
})
export class SmsModule {}
