import { Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import type { EnvVariables } from "../../../config/env.validation.js";
import { ParametresService } from "../../../systeme/parametres.service.js";
import type { ResultatTransmission, SmsProvider } from "./sms-provider.interface.js";

const DELAI_MAX_MS = 15_000;

/** Porte `viaTwilio` de `lib/server/passerelle-sms.ts`. Basic auth, `MessagingServiceSid` si l'expéditeur
 * commence par `MG`, sinon `From`. 4xx (hors 429) = échec définitif ; 429/5xx/timeout = à réessayer. */
@Injectable()
export class TwilioProvider implements SmsProvider {
  constructor(
    private readonly config: ConfigService<EnvVariables, true>,
    private readonly parametres: ParametresService,
  ) {}

  async envoyer(destinataire: string, message: string): Promise<ResultatTransmission> {
    const compte = this.config.get("CIRAS_SMS_COMPTE", { infer: true });
    const secret = this.config.get("CIRAS_SMS_SECRET", { infer: true });
    const expediteur = await this.parametres.expediteurSms();
    const base = this.config.get("CIRAS_SMS_URL", { infer: true }) ?? "https://api.twilio.com";
    if (!compte || !secret || !expediteur) {
      return { ok: false, erreur: "Passerelle Twilio non configurée.", definitif: true };
    }

    const corps = new URLSearchParams({ To: destinataire, Body: message });
    if (expediteur.startsWith("MG")) corps.set("MessagingServiceSid", expediteur);
    else corps.set("From", expediteur);

    const controleur = new AbortController();
    const minuteur = setTimeout(() => controleur.abort(), DELAI_MAX_MS);
    try {
      const reponse = await fetch(`${base}/2010-04-01/Accounts/${compte}/Messages.json`, {
        method: "POST",
        headers: {
          Authorization: `Basic ${Buffer.from(`${compte}:${secret}`).toString("base64")}`,
          "Content-Type": "application/x-www-form-urlencoded",
        },
        body: corps,
        signal: controleur.signal,
      });
      const donnees = (await reponse.json().catch(() => null)) as { sid?: string; message?: string } | null;
      if (reponse.ok) return { ok: true, idExterne: donnees?.sid ?? null };
      const definitif = reponse.status !== 429 && reponse.status < 500;
      return { ok: false, erreur: donnees?.message ?? `Twilio a répondu ${reponse.status}.`, definitif };
    } catch (erreur) {
      return { ok: false, erreur: erreur instanceof Error ? erreur.message : "Erreur réseau Twilio.", definitif: false };
    } finally {
      clearTimeout(minuteur);
    }
  }
}
