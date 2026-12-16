import { Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import type { EnvVariables } from "../../../config/env.validation.js";
import { ParametresService } from "../../../systeme/parametres.service.js";
import type { ResultatTransmission, SmsProvider } from "./sms-provider.interface.js";

const DELAI_MAX_MS = 15_000;
/** Expéditeur partagé de D7 : celui des essais livrés au Congo tant qu'aucun Sender ID n'est enregistré. */
const EXPEDITEUR_PAR_DEFAUT = "SignOTP";

/** D7 Networks : jeton Bearer (`CIRAS_SMS_SECRET`), `originator` = `CIRAS_SMS_EXPEDITEUR` (« SignOTP » par défaut).
 * 4xx (hors 429) = échec définitif ; 429/5xx/timeout = à réessayer. */
@Injectable()
export class D7Provider implements SmsProvider {
  constructor(
    private readonly config: ConfigService<EnvVariables, true>,
    private readonly parametres: ParametresService,
  ) {}

  async envoyer(destinataire: string, message: string): Promise<ResultatTransmission> {
    const jeton = this.config.get("CIRAS_SMS_SECRET", { infer: true });
    const expediteur = (await this.parametres.expediteurSms()) ?? EXPEDITEUR_PAR_DEFAUT;
    const base = this.config.get("CIRAS_SMS_URL", { infer: true }) ?? "https://api.d7networks.com";
    if (!jeton) return { ok: false, erreur: "Passerelle D7 non configurée.", definitif: true };

    const controleur = new AbortController();
    const minuteur = setTimeout(() => controleur.abort(), DELAI_MAX_MS);
    try {
      const reponse = await fetch(`${base}/messages/v1/send`, {
        method: "POST",
        headers: { Authorization: `Bearer ${jeton}`, "Content-Type": "application/json", Accept: "application/json" },
        // « auto » : D7 choisit l'encodage selon le contenu, pour que les accents du français ne soient pas déformés.
        body: JSON.stringify({
          messages: [{ channel: "sms", recipients: [destinataire], content: message, msg_type: "text", data_coding: "auto" }],
          message_globals: { originator: expediteur },
        }),
        signal: controleur.signal,
      });
      const donnees = (await reponse.json().catch(() => null)) as { request_id?: string; detail?: unknown; message?: string } | null;
      if (reponse.ok) return { ok: true, idExterne: donnees?.request_id ?? null };
      const detail = typeof donnees?.detail === "string" ? donnees.detail : donnees?.message;
      const definitif = reponse.status !== 429 && reponse.status < 500;
      return { ok: false, erreur: detail ?? `D7 a répondu ${reponse.status}.`, definitif };
    } catch (erreur) {
      return { ok: false, erreur: erreur instanceof Error ? erreur.message : "Erreur réseau D7.", definitif: false };
    } finally {
      clearTimeout(minuteur);
    }
  }
}
