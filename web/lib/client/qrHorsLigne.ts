import { hmac } from "@noble/hashes/hmac.js";
import { sha256 } from "@noble/hashes/sha2.js";

/**
 * Génération locale du QR de pointage (CU18 hors ligne) - port de `backend/src/pointage/regles.ts` +
 * `qr-code.ts` côté web, identique bit à bit à `mobile/lib/qrHorsLigne.ts` (même dépendance `@noble/hashes`,
 * même vecteur de test). Permet à la tablette/au poste enseignant de continuer à afficher un QR valide sans
 * réseau, tant que `secretSeance` a été obtenu au moins une fois (démarrage ou lecture du QR en ligne).
 */

const PREFIXE_QR = "CIRAS";
export const DUREE_VALIDITE_QR_MS = 30_000;
const LONGUEUR_HMAC_OCTETS = 10;

const ALPHABET_BASE64URL = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";

function octetsVersBase64Url(octets: Uint8Array): string {
  let resultat = "";
  for (let i = 0; i < octets.length; i += 3) {
    const b0 = octets[i];
    const b1 = octets[i + 1];
    const b2 = octets[i + 2];
    resultat += ALPHABET_BASE64URL[b0 >> 2];
    resultat += ALPHABET_BASE64URL[((b0 & 0x03) << 4) | (b1 === undefined ? 0 : b1 >> 4)];
    if (b1 !== undefined) resultat += ALPHABET_BASE64URL[((b1 & 0x0f) << 2) | (b2 === undefined ? 0 : b2 >> 6)];
    if (b2 !== undefined) resultat += ALPHABET_BASE64URL[b2 & 0x3f];
  }
  return resultat;
}

export function trancheTemporelle(instant: Date): number {
  return Math.floor(instant.getTime() / DUREE_VALIDITE_QR_MS);
}

export function instantDeTranche(tranche: number): Date {
  return new Date(tranche * DUREE_VALIDITE_QR_MS);
}

/** Vecteur de référence (identique au backend et à mobile) : calculerHmacQR("secret-vecteur-fixe", "sea_ref",
 * 1_000_000) === "ttaRPYB5XiKBLA". */
export function calculerHmacQR(secretSeance: string, seanceId: string, tranche: number): string {
  const cle = new TextEncoder().encode(secretSeance);
  const message = new TextEncoder().encode(`${seanceId}|${tranche}`);
  const digest = hmac(sha256, cle, message);
  return octetsVersBase64Url(digest.subarray(0, LONGUEUR_HMAC_OCTETS));
}

export function construireQRSigne(seanceId: string, tranche: number, hmacValeur: string): string {
  return `${PREFIXE_QR}|${seanceId}|${tranche}:${hmacValeur}`;
}

export function qrLocal(secretSeance: string, seanceId: string, instant: Date = new Date()): { contenu: string; genereA: Date; expireA: Date } {
  const tranche = trancheTemporelle(instant);
  const genereA = instantDeTranche(tranche);
  return {
    contenu: construireQRSigne(seanceId, tranche, calculerHmacQR(secretSeance, seanceId, tranche)),
    genereA,
    expireA: new Date(genereA.getTime() + DUREE_VALIDITE_QR_MS),
  };
}
