import { randomBytes, randomInt, createHash } from "node:crypto";
import { hash, verify } from "argon2";
import { hacherAvecCleSecrete } from "../common/util/chiffrement.js";

/**
 * Porte `lib/server/securite.ts` côté Next.js, avec deux durcissements assumés dans le plan de migration :
 *   - argon2id au lieu de scrypt (aucune donnée réelle à migrer, seulement du seed/démo - bascule propre) ;
 *   - les jetons de session et codes de vérification ne sont plus stockés en clair, seulement leur empreinte
 *     (`hacherJeton`/`hacherCode`) - les OTP utilisent un HMAC secret, résistant au test hors ligne des 6 chiffres.
 */

// Paramètres de base OWASP pour argon2id ; à ajuster une fois mesurée la latence réelle sur l'instance Render
// (Phase 1, exit criteria : un compte de plus ne doit pas coûter plus de ~250ms de hachage).
const PARAMETRES_ARGON2 = { memoryCost: 19 * 1024, timeCost: 2, parallelism: 1 };

export async function hacherMotDePasse(motDePasse: string): Promise<string> {
  return hash(motDePasse, PARAMETRES_ARGON2);
}

/** `verify` d'argon2 est déjà en temps constant - pas besoin d'un `timingSafeEqual` manuel comme avec scrypt. */
export async function verifierMotDePasse(motDePasse: string, hachage: string): Promise<boolean> {
  try {
    return await verify(hachage, motDePasse);
  } catch {
    // Hachage corrompu ou dans un format inattendu (ex. ancien format scrypt non migré) : toujours refuser.
    return false;
  }
}

/**
 * Politique de robustesse : au moins 8 caractères, au moins une lettre et un chiffre - identique à
 * `erreurRobustesse` côté Next.js. Retourne un message d'erreur, ou `null` si le mot de passe est acceptable.
 */
export function erreurRobustesse(motDePasse: string): string | null {
  if (motDePasse.length < 8) return "Le mot de passe doit contenir au moins 8 caractères.";
  if (!/[a-zA-Z]/.test(motDePasse)) return "Le mot de passe doit contenir au moins une lettre.";
  if (!/\d/.test(motDePasse)) return "Le mot de passe doit contenir au moins un chiffre.";
  return null;
}

/** Jeton de session opaque (32 octets aléatoires, base64url) - jamais un JWT, voir la note de sécurité du plan. */
export function nouveauJeton(): string {
  return randomBytes(32).toString("base64url");
}

export function hacherJeton(jeton: string): string {
  return createHash("sha256").update(jeton).digest("hex");
}

/** Code de vérification à 6 chiffres (mot de passe oublié CU26, changement de téléphone CU34). */
export function codeUsageUnique(): string {
  return String(randomInt(0, 1_000_000)).padStart(6, "0");
}

export function hacherCode(code: string): string {
  return hacherAvecCleSecrete(code, "code-verification");
}

/**
 * Numéro national congolais (Congo-Brazzaville, indicatif +242, plan de numérotation UIT) : 9 chiffres, mobiles
 * commençant par 04, 05 ou 06, soit « 0X XXX XX XX ». Le 0 initial est conservé dans la forme internationale.
 */
const NATIONAL_CONGO = /^0[456]\d{7}$/;
const FORMAT_TELEPHONE = /^\+2420[456]\d{7}$/;

/**
 * Forme canonique « +242XXXXXXXXX » - identique à `normaliserTelephone` côté Next.js. « 06 123 45 67 »,
 * « +242 06 123 45 67 », « 00242061234567 » et « 242061234567 » désignent le même numéro et donnent la même
 * valeur (c'est elle que protège l'index unique). Un numéro qui n'est pas congolais est seulement nettoyé, et
 * `erreurFormatTelephone` le refuse.
 */
export function normaliserTelephone(contact: string): string {
  const nettoye = contact.replace(/[^\d+]/g, "");
  const chiffres = nettoye.replace(/^\+/, "").replace(/^00/, "");
  if (NATIONAL_CONGO.test(chiffres)) return `+242${chiffres}`;
  if (chiffres.startsWith("242") && NATIONAL_CONGO.test(chiffres.slice(3))) return `+${chiffres}`;
  return nettoye;
}

export const MESSAGE_FORMAT_TELEPHONE = "Numéro congolais invalide : 9 chiffres commençant par 04, 05 ou 06 (ex. +242 06 123 45 67).";

export function erreurFormatTelephone(contact: string): string | null {
  return FORMAT_TELEPHONE.test(normaliserTelephone(contact)) ? null : MESSAGE_FORMAT_TELEPHONE;
}
