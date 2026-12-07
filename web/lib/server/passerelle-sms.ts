// Passerelle SMS : transmet un message à un fournisseur réel (composant « Service de notification », CU16/21/26/34).
// Module autonome : il ne connaît ni la base ni l'API, seulement le protocole HTTP des fournisseurs (et la règle
// des numéros congolais, module pur).
//
// Configuration par variables d'environnement (voir .env.example) :
//   CIRAS_SMS_FOURNISSEUR  twilio | africastalking
//   CIRAS_SMS_COMPTE       Account SID (Twilio) ou nom d'utilisateur (Africa's Talking)
//   CIRAS_SMS_SECRET       Auth Token (Twilio) ou clé d'API (Africa's Talking)
//   CIRAS_SMS_EXPEDITEUR   numéro / identifiant d'expéditeur (obligatoire pour Twilio, facultatif pour Africa's Talking)
//   CIRAS_SMS_URL          adresse de base du fournisseur, pour un bac à sable ou un serveur de test
import { normaliserTelephone } from "@/lib/telephone";

export type Fournisseur = "twilio" | "africastalking";

export type ConfigurationPasserelle = {
  fournisseur: Fournisseur;
  compte: string;
  secret: string;
  expediteur: string | null;
  url: string | null;
};

export type ResultatTransmission = { ok: true; idExterne: string | null } | { ok: false; erreur: string; definitif: boolean };

const DELAI_MAX_MS = 15_000;

/** Renvoie la configuration, ou null si la passerelle n'est pas (entièrement) configurée. */
export function configurationPasserelle(env: Record<string, string | undefined> = process.env): ConfigurationPasserelle | null {
  const fournisseur = env.CIRAS_SMS_FOURNISSEUR?.trim().toLowerCase();
  if (fournisseur !== "twilio" && fournisseur !== "africastalking") return null;
  const compte = env.CIRAS_SMS_COMPTE?.trim();
  const secret = env.CIRAS_SMS_SECRET?.trim();
  const expediteur = env.CIRAS_SMS_EXPEDITEUR?.trim() || null;
  if (!compte || !secret) return null;
  if (fournisseur === "twilio" && !expediteur) return null;
  return { fournisseur, compte, secret, expediteur, url: env.CIRAS_SMS_URL?.trim().replace(/\/$/, "") || null };
}

/** Liste d'autorisation facultative : tant qu'elle est renseignée, aucun SMS ne part vers un autre numéro (démonstration). */
export function numeroAutorise(numero: string, env: Record<string, string | undefined> = process.env): boolean {
  const liste = env.CIRAS_SMS_DESTINATAIRES_AUTORISES?.split(",").map((n) => n.trim()).filter(Boolean);
  if (!liste || liste.length === 0) return true;
  return liste.some((entree) => numero === entree || numero.startsWith(entree));
}

/** Format international E.164 exigé par les fournisseurs (« +242066100001 »), ou null si le numéro n'est pas exploitable. */
export function versE164(contact: string): string | null {
  // Un numéro national congolais (« 061234567 ») reçoit l'indicatif +242 au lieu d'un « + » qui le rendrait faux.
  let numero = normaliserTelephone(contact);
  if (numero.startsWith("00")) numero = `+${numero.slice(2)}`;
  return /^\+\d{9,15}$/.test(numero) ? numero : null;
}

async function requete(url: string, options: RequestInit): Promise<Response> {
  const controle = new AbortController();
  const minuteur = setTimeout(() => controle.abort(), DELAI_MAX_MS);
  try {
    return await fetch(url, { ...options, signal: controle.signal });
  } finally {
    clearTimeout(minuteur);
  }
}

async function viaTwilio(config: ConfigurationPasserelle, numero: string, message: string): Promise<ResultatTransmission> {
  const corps = new URLSearchParams({ To: numero, Body: message });
  // Un identifiant « MG… » désigne un service de messagerie Twilio, sinon c'est un numéro ou un nom d'expéditeur.
  corps.set(config.expediteur!.startsWith("MG") ? "MessagingServiceSid" : "From", config.expediteur!);
  const reponse = await requete(`${config.url ?? "https://api.twilio.com"}/2010-04-01/Accounts/${encodeURIComponent(config.compte)}/Messages.json`, {
    method: "POST",
    headers: { Authorization: `Basic ${Buffer.from(`${config.compte}:${config.secret}`).toString("base64")}`, "Content-Type": "application/x-www-form-urlencoded", Accept: "application/json" },
    body: corps,
  });
  const json = (await reponse.json().catch(() => null)) as { sid?: string; message?: string; code?: number } | null;
  if (reponse.ok) return { ok: true, idExterne: json?.sid ?? null };
  const detail = json?.message ? `${json.message}${json.code ? ` (code ${json.code})` : ""}` : `HTTP ${reponse.status}`;
  // 4xx : requête ou compte en cause, inutile de réessayer (sauf 429) ; 5xx : incident chez le fournisseur.
  return { ok: false, erreur: `Twilio : ${detail}`, definitif: reponse.status >= 400 && reponse.status < 500 && reponse.status !== 429 };
}

const CODES_AT_SUCCES = new Set([100, 101, 102]);
const CODES_AT_TRANSITOIRES = new Set([500, 501, 502]);

async function viaAfricasTalking(config: ConfigurationPasserelle, numero: string, message: string): Promise<ResultatTransmission> {
  const corps = new URLSearchParams({ username: config.compte, to: numero, message });
  if (config.expediteur) corps.set("from", config.expediteur);
  const reponse = await requete(`${config.url ?? "https://api.africastalking.com"}/version1/messaging`, {
    method: "POST",
    headers: { apiKey: config.secret, "Content-Type": "application/x-www-form-urlencoded", Accept: "application/json" },
    body: corps,
  });
  const json = (await reponse.json().catch(() => null)) as { SMSMessageData?: { Message?: string; Recipients?: { statusCode: number; status: string; messageId?: string }[] } } | null;
  const destinataire = json?.SMSMessageData?.Recipients?.[0];
  if (reponse.ok && destinataire && CODES_AT_SUCCES.has(destinataire.statusCode)) return { ok: true, idExterne: destinataire.messageId ?? null };
  if (destinataire) {
    return { ok: false, erreur: `Africa's Talking : ${destinataire.status} (code ${destinataire.statusCode})`, definitif: !CODES_AT_TRANSITOIRES.has(destinataire.statusCode) };
  }
  const detail = json?.SMSMessageData?.Message ?? `HTTP ${reponse.status}`;
  return { ok: false, erreur: `Africa's Talking : ${detail}`, definitif: reponse.status >= 400 && reponse.status < 500 && reponse.status !== 429 };
}

/** Envoie un SMS. Ne lève jamais : toute panne est renvoyée sous forme de résultat, classée définitive ou à retenter. */
export async function transmettre(destinataire: string, message: string, config: ConfigurationPasserelle): Promise<ResultatTransmission> {
  const numero = versE164(destinataire);
  if (!numero) return { ok: false, erreur: "Numéro de téléphone inexploitable (format international attendu).", definitif: true };
  try {
    return config.fournisseur === "twilio" ? await viaTwilio(config, numero, message) : await viaAfricasTalking(config, numero, message);
  } catch (e) {
    const expire = e instanceof Error && e.name === "AbortError";
    return { ok: false, erreur: expire ? "Le fournisseur SMS n'a pas répondu à temps." : "Fournisseur SMS injoignable.", definitif: false };
  }
}
