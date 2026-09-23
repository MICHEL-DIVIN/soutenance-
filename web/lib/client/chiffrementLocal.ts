"use client";

/**
 * Chiffrement du stockage local (AES-256-GCM, Web Crypto) — côté web, seul `qrCache.ts` (secret de séance QR,
 * CU18 hors ligne) en a besoin : le token de session est un cookie httpOnly, jamais accessible en JS, donc
 * déjà hors de portée d'un script qui lirait `localStorage`.
 *
 * Limite assumée, à ne pas survendre : un navigateur n'a pas d'enclave sécurisée comme le Keychain/Keystore
 * mobile (`mobile/lib/chiffrementLocal.ts`). La clé est donc elle-même générée et conservée dans
 * `localStorage`, au même endroit que la donnée qu'elle protège — ce qui bloque une inspection triviale du
 * stockage brut (fichier de profil navigateur, sauvegarde), mais n'apporte AUCUNE protection contre un
 * attaquant qui peut déjà exécuter du JavaScript sur la page (XSS, extension malveillante) : il peut relire la
 * clé exactement comme le ferait l'application.
 */

const CLE_STOCKAGE = "ciras:cle-locale";
const LONGUEUR_NONCE = 12;

let cleCache: CryptoKey | null = null;

function versBase64Url(octets: Uint8Array): string {
  let binaire = "";
  octets.forEach((o) => (binaire += String.fromCharCode(o)));
  return btoa(binaire).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function depuisBase64Url(texte: string): Uint8Array {
  const binaire = atob(texte.replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(binaire, (c) => c.charCodeAt(0));
}

async function obtenirCle(): Promise<CryptoKey> {
  if (cleCache) return cleCache;
  const existante = window.localStorage.getItem(CLE_STOCKAGE);
  if (existante) {
    cleCache = await crypto.subtle.importKey("raw", depuisBase64Url(existante) as BufferSource, "AES-GCM", false, ["encrypt", "decrypt"]);
    return cleCache;
  }
  const nouvelle = await crypto.subtle.generateKey({ name: "AES-GCM", length: 256 }, true, ["encrypt", "decrypt"]);
  window.localStorage.setItem(CLE_STOCKAGE, versBase64Url(new Uint8Array(await crypto.subtle.exportKey("raw", nouvelle))));
  cleCache = nouvelle;
  return nouvelle;
}

export async function chiffrer(texte: string): Promise<string> {
  const cle = await obtenirCle();
  const nonce = crypto.getRandomValues(new Uint8Array(LONGUEUR_NONCE));
  const chiffre = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv: nonce }, cle, new TextEncoder().encode(texte)));
  const charge = new Uint8Array(nonce.length + chiffre.length);
  charge.set(nonce, 0);
  charge.set(chiffre, nonce.length);
  return versBase64Url(charge);
}

export async function dechiffrer(valeur: string): Promise<string> {
  const cle = await obtenirCle();
  const charge = depuisBase64Url(valeur);
  const clair = await crypto.subtle.decrypt({ name: "AES-GCM", iv: charge.subarray(0, LONGUEUR_NONCE) as BufferSource }, cle, charge.subarray(LONGUEUR_NONCE) as BufferSource);
  return new TextDecoder().decode(clair);
}
