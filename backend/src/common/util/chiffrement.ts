import { createCipheriv, createDecipheriv, createHmac, randomBytes } from "node:crypto";

/**
 * Chiffrement au repos (AES-256-GCM) des données sensibles - identité (nom, prénom, contact, date de
 * naissance, voir `entities/*.ts`) et fichiers justificatifs (`storage/*.ts`). La clé est unique, lue une
 * seule fois depuis `CIRAS_CLE_CHIFFREMENT` (validée par `config/env.validation.ts`, donc garantie présente
 * et de la bonne longueur au démarrage).
 *
 * Deux variantes :
 * - `chiffrer`/`dechiffrer` : IV aléatoire (non déterministe, la valeur sûre par défaut) - pour tout champ
 *   jamais comparé par égalité en base (nom, prénom, date de naissance, contenu de fichier). Deux
 *   chiffrements de la même valeur ne se ressemblent jamais.
 * - `chiffrerDeterministe` : IV dérivé de la valeur elle-même (HMAC-SHA256 tronqué) - réservé aux champs
 *   recherchés par égalité SQL (`WHERE contact = ...`), ex. `UtilisateurEntity.contact`/`ParentEntity.contact`.
 *   Un même numéro produit toujours le même chiffré, ce qui permet à `Repository.findOne({ where: { contact } })`
 *   de continuer à fonctionner sans réécriture (TypeORM applique le transformer sur la valeur recherchée). Fuite
 *   structurelle assumée : deux lignes partageant la même valeur en clair sont reconnaissables comme telles par
 *   quiconque lit la base (mais ne peut pas la déchiffrer sans la clé) - c'est le compromis standard de tout
 *   chiffrement « recherchable par égalité », à accepter en connaissance de cause sur un champ à faible entropie
 *   comme un numéro de téléphone.
 *
 * Format de sortie (texte) : `IV(12) || tag(16) || chiffré`, encodé en base64url.
 */

const ALGORITHME = "aes-256-gcm";
const LONGUEUR_IV = 12;
const LONGUEUR_TAG = 16;

let cleCache: Buffer | null = null;

function cle(): Buffer {
  if (cleCache) return cleCache;
  const brute = process.env.CIRAS_CLE_CHIFFREMENT;
  if (!brute) throw new Error("CIRAS_CLE_CHIFFREMENT manquant : requis pour chiffrer/déchiffrer les données sensibles.");
  const tampon = Buffer.from(brute, "base64url");
  if (tampon.length !== 32) throw new Error("CIRAS_CLE_CHIFFREMENT doit être une clé de 32 octets encodée en base64url.");
  cleCache = tampon;
  return tampon;
}

function chiffrerOctetsAvecIv(clair: Buffer, iv: Buffer): Buffer {
  const chiffreur = createCipheriv(ALGORITHME, cle(), iv);
  const chiffre = Buffer.concat([chiffreur.update(clair), chiffreur.final()]);
  return Buffer.concat([iv, chiffreur.getAuthTag(), chiffre]);
}

export function dechiffrerOctets(valeur: Buffer): Buffer {
  const iv = valeur.subarray(0, LONGUEUR_IV);
  const tag = valeur.subarray(LONGUEUR_IV, LONGUEUR_IV + LONGUEUR_TAG);
  const chiffre = valeur.subarray(LONGUEUR_IV + LONGUEUR_TAG);
  const dechiffreur = createDecipheriv(ALGORITHME, cle(), iv);
  dechiffreur.setAuthTag(tag);
  return Buffer.concat([dechiffreur.update(chiffre), dechiffreur.final()]);
}

export function chiffrerOctets(clair: Buffer): Buffer {
  return chiffrerOctetsAvecIv(clair, randomBytes(LONGUEUR_IV));
}

export function chiffrer(clair: string): string {
  return chiffrerOctets(Buffer.from(clair, "utf8")).toString("base64url");
}

export function dechiffrer(valeur: string): string {
  return dechiffrerOctets(Buffer.from(valeur, "base64url")).toString("utf8");
}

export function chiffrerDeterministe(clair: string): string {
  const iv = createHmac("sha256", cle()).update(clair).digest().subarray(0, LONGUEUR_IV);
  return chiffrerOctetsAvecIv(Buffer.from(clair, "utf8"), iv).toString("base64url");
}

/** Empreinte HMAC avec une sous-clé dérivée et séparée par usage (ex. OTP à faible entropie). */
export function hacherAvecCleSecrete(valeur: string, contexte: string): string {
  const cleDerivee = createHmac("sha256", cle()).update(`ciras:${contexte}:v1`).digest();
  return createHmac("sha256", cleDerivee).update(valeur).digest("hex");
}
