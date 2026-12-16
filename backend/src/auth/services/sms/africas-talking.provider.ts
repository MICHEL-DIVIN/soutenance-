import { Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import type { EnvVariables } from "../../../config/env.validation.js";
import { ParametresService } from "../../../systeme/parametres.service.js";
import type { ResultatTransmission, SmsProvider } from "./sms-provider.interface.js";

const DELAI_MAX_MS = 15_000;
const CODES_SUCCES = new Set([100, 101, 102]);
const CODES_TRANSITOIRES = new Set([500, 501, 502]);

/** Porte `viaAfricasTalking` de `lib/server/passerelle-sms.ts`. */
@Injectable()
export class AfricasTalkingProvider implements SmsProvider {
  constructor(
    private readonly config: ConfigService<EnvVariables, true>,
    private readonly parametres: ParametresService,
  ) {}

  async envoyer(destinataire: string, message: string): Promise<ResultatTransmission> {
    const compte = this.config.get("CIRAS_SMS_COMPTE", { infer: true });
    const secret = this.config.get("CIRAS_SMS_SECRET", { infer: true });
    const expediteur = await this.parametres.expediteurSms();
    const base = this.config.get("CIRAS_SMS_URL", { infer: true }) ?? "https://api.africastalking.com";
    if (!compte || !secret) {
      return { ok: false, erreur: "Passerelle Africa's Talking non configurée.", definitif: true };
    }

    const corps = new URLSearchParams({ username: compte, to: destinataire, message });
    if (expediteur) corps.set("from", expediteur);

    const controleur = new AbortController();
    const minuteur = setTimeout(() => controleur.abort(), DELAI_MAX_MS);
    try {
      const reponse = await fetch(`${base}/version1/messaging`, {
        method: "POST",
        headers: { apiKey: secret, "Content-Type": "application/x-www-form-urlencoded", Accept: "application/json" },
        body: corps,
        signal: controleur.signal,
      });
      const donnees = (await reponse.json().catch(() => null)) as
        | { SMSMessageData?: { Recipients?: { status: string; statusCode: number; messageId?: string }[] } }
        | null;
      const destinataireReponse = donnees?.SMSMessageData?.Recipients?.[0];

      if (reponse.ok && destinataireReponse && CODES_SUCCES.has(destinataireReponse.statusCode)) {
        return { ok: true, idExterne: destinataireReponse.messageId ?? null };
      }

      const code = destinataireReponse?.statusCode ?? reponse.status;
      const definitif = !CODES_TRANSITOIRES.has(code);
      return { ok: false, erreur: destinataireReponse?.status ?? `Africa's Talking a répondu ${reponse.status}.`, definitif };
    } catch (erreur) {
      return { ok: false, erreur: erreur instanceof Error ? erreur.message : "Erreur réseau Africa's Talking.", definitif: false };
    } finally {
      clearTimeout(minuteur);
    }
  }
}
