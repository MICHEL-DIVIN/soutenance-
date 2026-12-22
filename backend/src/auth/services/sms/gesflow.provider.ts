import { Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import type { EnvVariables } from "../../../config/env.validation.js";
import { ParametresService } from "../../../systeme/parametres.service.js";
import type { ResultatTransmission, SmsProvider } from "./sms-provider.interface.js";

const DELAI_MAX_MS = 15_000;
/** Longueur maximale d'un texte accepté par l'API (`text`, 1600 caractères). */
const TEXTE_MAX = 1600;

type ReponseGesflow = {
  data?: { id?: number | string; status?: string; failure_reason?: string | null };
  message?: string;
  errors?: Record<string, string[]>;
};

/**
 * GESFLOW SENDER (passerelle SMS congolaise, https://sender.gesflow.biz) : `POST /api/v1/messages`,
 * clé API en `Authorization: Bearer` (`CIRAS_SMS_SECRET`, format `<id>|<secret>`, créée dans Compte → Clés API).
 *
 * - Expéditeur : le Sender ID réglé par l'administrateur (`sms_expediteur`, sinon `CIRAS_SMS_EXPEDITEUR`) ; s'il
 *   est absent, le champ n'est pas envoyé et Gesflow prend le Sender ID par défaut du compte.
 * - `Idempotency-Key` = identifiant de l'envoi : une reprise après une coupure réseau ne crée pas un second SMS
 *   et ne débite pas deux fois le solde (clés conservées 24 heures par Gesflow).
 * - 401/404/422 = échec définitif (clé invalide, numéro non congolais, solde insuffisant, Sender ID inconnu) ;
 *   409 (requête identique encore en cours), 429, 5xx et coupure réseau = à réessayer.
 * - Avec une clé de test (sandbox), rien n'est envoyé ni débité ; la réponse porte déjà le statut simulé.
 * - `User-Agent` explicite : le pare-feu de Gesflow (Cloudflare, erreur 1010) refuse les clients sans signature.
 */
@Injectable()
export class GesflowProvider implements SmsProvider {
  constructor(
    private readonly config: ConfigService<EnvVariables, true>,
    private readonly parametres: ParametresService,
  ) {}

  async envoyer(destinataire: string, message: string, reference?: string): Promise<ResultatTransmission> {
    const cle = this.config.get("CIRAS_SMS_SECRET", { infer: true });
    if (!cle) return { ok: false, erreur: "Passerelle Gesflow non configurée.", definitif: true };
    const base = (this.config.get("CIRAS_SMS_URL", { infer: true }) ?? "https://sender.gesflow.biz").replace(/\/+$/, "");
    const expediteur = await this.parametres.expediteurSms();

    const entetes: Record<string, string> = {
      Authorization: `Bearer ${cle}`,
      "Content-Type": "application/json",
      Accept: "application/json",
      "User-Agent": "eduKa/1.0",
    };
    if (reference) entetes["Idempotency-Key"] = reference;

    const controleur = new AbortController();
    const minuteur = setTimeout(() => controleur.abort(), DELAI_MAX_MS);
    try {
      const reponse = await fetch(`${base}/api/v1/messages`, {
        method: "POST",
        headers: entetes,
        body: JSON.stringify({
          channel: "sms",
          // Gesflow attend 242 suivi de 9 chiffres, sans « + » (il le retirerait de lui-même).
          phone: destinataire.replace(/^\+/, ""),
          text: message.slice(0, TEXTE_MAX),
          ...(expediteur ? { sender_id: expediteur } : {}),
        }),
        signal: controleur.signal,
      });
      const donnees = (await reponse.json().catch(() => null)) as ReponseGesflow | null;

      if (reponse.ok) {
        // En sandbox, la réponse porte déjà le statut final : « failed » pour le numéro d'essai 242000000000.
        if (donnees?.data?.status === "failed") {
          return { ok: false, erreur: donnees.data.failure_reason ?? "Gesflow : envoi refusé.", definitif: true };
        }
        const id = donnees?.data?.id;
        return { ok: true, idExterne: id === undefined || id === null ? null : String(id) };
      }

      const premiereErreur = donnees?.errors ? Object.values(donnees.errors).flat()[0] : undefined;
      const detail = premiereErreur ?? donnees?.message ?? `Gesflow a répondu ${reponse.status}.`;
      const definitif = reponse.status !== 409 && reponse.status !== 429 && reponse.status < 500;
      return { ok: false, erreur: `Gesflow : ${detail}`, definitif };
    } catch (erreur) {
      return { ok: false, erreur: erreur instanceof Error ? erreur.message : "Erreur réseau Gesflow.", definitif: false };
    } finally {
      clearTimeout(minuteur);
    }
  }
}
