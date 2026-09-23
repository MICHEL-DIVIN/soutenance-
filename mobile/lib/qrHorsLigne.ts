import { hmac } from "@noble/hashes/hmac.js";
import { sha256 } from "@noble/hashes/sha2.js";
import { octetsVersBase64Url } from "./base64";

/**
 * Génération locale du QR de pointage (CU18 hors ligne) — port de `backend/src/pointage/regles.ts` +
 * `qr-code.ts` côté mobile, pour que le téléphone du prof puisse continuer à afficher un QR valide sans
 * réseau, tant qu'il a obtenu `secretSeance` au moins une fois (au démarrage ou à une lecture du QR en ligne).
 * Aucune dépendance à `Buffer` ni à un polyfill crypto natif : `@noble/hashes` est du JS pur, et l'encodage
 * base64url est fait à la main (`lib/base64.ts`) pour rester portable sur Hermes.
 *
 * La compatibilité avec l'implémentation backend (`node:crypto`) est couverte par un vecteur de test figé,
 * partagé entre `backend/src/pointage/qr-code.spec.ts` et ce fichier (voir les commentaires ci-dessous).
 */

const PREFIXE_QR = "CIRAS";
export const DUREE_VALIDITE_QR_MS = 30_000;
const LONGUEUR_HMAC_OCTETS = 10;

/** Découpe le temps en tranches de 30s ancrées sur l'epoch — identique à `regles.ts::trancheTemporelle` côté
 * backend : deux appareils indépendants calculent la même tranche à un instant donné, sans réseau. */
export function trancheTemporelle(instant: Date): number {
  return Math.floor(instant.getTime() / DUREE_VALIDITE_QR_MS);
}

export function instantDeTranche(tranche: number): Date {
  return new Date(tranche * DUREE_VALIDITE_QR_MS);
}

/** Même dérivation que `backend/src/pointage/qr-code.ts::calculerHmacQR` : HMAC-SHA256(secretSeance,
 * "seanceId|tranche"), tronqué à 10 octets, encodé en base64url. Vecteur de référence (à rejouer si ce fichier
 * change) : calculerHmacQR("secret-vecteur-fixe", "sea_ref", 1_000_000) === "ttaRPYB5XiKBLA". */
export function calculerHmacQR(secretSeance: string, seanceId: string, tranche: number): string {
  const cle = new TextEncoder().encode(secretSeance);
  const message = new TextEncoder().encode(`${seanceId}|${tranche}`);
  const digest = hmac(sha256, cle, message);
  return octetsVersBase64Url(digest.subarray(0, LONGUEUR_HMAC_OCTETS));
}

export function construireQRSigne(seanceId: string, tranche: number, hmacValeur: string): string {
  return `${PREFIXE_QR}|${seanceId}|${tranche}:${hmacValeur}`;
}

/** Contenu du QR à afficher à l'instant donné (`Date.now()` par défaut) — pure fonction de `secretSeance`, ne
 * nécessite aucun appel réseau. */
export function qrLocal(secretSeance: string, seanceId: string, instant: Date = new Date()): { contenu: string; genereA: Date; expireA: Date } {
  const tranche = trancheTemporelle(instant);
  const genereA = instantDeTranche(tranche);
  return {
    contenu: construireQRSigne(seanceId, tranche, calculerHmacQR(secretSeance, seanceId, tranche)),
    genereA,
    expireA: new Date(genereA.getTime() + DUREE_VALIDITE_QR_MS),
  };
}
