import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";

const LONGUEUR_HMAC_OCTETS = 10; // 80 bits, largement suffisant contre un tiers qui n'a pas le secret

/** Secret unique par séance (CU18 hors ligne), distribué une seule fois au démarrage - jamais réutilisé pour
 * une autre séance, jamais renvoyé qu'au titulaire/remplaçant authentifié (voir `PointageService`). */
export function genererSecretSeance(): string {
  return randomBytes(32).toString("base64url");
}

/** HMAC-SHA256(secretSeance, seanceId|tranche), tronqué. Déterministe : deux appareils qui connaissent le
 * même secret calculent le même code pour une tranche donnée, sans aucun aller-retour réseau. */
export function calculerHmacQR(secretSeance: string, seanceId: string, tranche: number): string {
  return createHmac("sha256", secretSeance)
    .update(`${seanceId}|${tranche}`)
    .digest()
    .subarray(0, LONGUEUR_HMAC_OCTETS)
    .toString("base64url");
}

/** Comparaison en temps constant, pour ne pas fuiter d'information sur le HMAC attendu via le timing. */
export function hmacValide(attendu: string, recu: string): boolean {
  const a = Buffer.from(attendu, "base64url");
  const b = Buffer.from(recu, "base64url");
  return a.length === b.length && timingSafeEqual(a, b);
}
