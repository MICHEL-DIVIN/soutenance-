/**
 * Numéros congolais (Congo-Brazzaville, indicatif +242, plan de numérotation UIT) : 9 chiffres nationaux,
 * préfixes 04, 05 et 06 (« 06 123 45 67 »). Même règle que `backend/src/auth/securite.ts`.
 * Module pur : utilisé par les formulaires (navigateur) et par le serveur Next.js.
 */
const NATIONAL_CONGO = /^0[456]\d{7}$/;
const FORMAT_TELEPHONE = /^\+2420[456]\d{7}$/;

export const MESSAGE_FORMAT_TELEPHONE = "Numéro congolais invalide : 9 chiffres commençant par 04, 05 ou 06 (ex. +242 06 123 45 67).";

/** Motif HTML (attribut `pattern`) : espaces, points et tirets tolérés, indicatif +242 / 00242 facultatif. */
export const MOTIF_TELEPHONE = String.raw`(\+|00)?\s*(242)?[\s.\-]*0[456]([\s.\-]*[0-9]){7}\s*`;

/** Forme canonique « +242XXXXXXXXX » ; un numéro non congolais est seulement nettoyé (puis refusé). */
export function normaliserTelephone(contact: string): string {
  const nettoye = contact.replace(/[^\d+]/g, "");
  const chiffres = nettoye.replace(/^\+/, "").replace(/^00/, "");
  if (NATIONAL_CONGO.test(chiffres)) return `+242${chiffres}`;
  if (chiffres.startsWith("242") && NATIONAL_CONGO.test(chiffres.slice(3))) return `+${chiffres}`;
  return nettoye;
}

export function estTelephoneValide(contact: string): boolean {
  return FORMAT_TELEPHONE.test(normaliserTelephone(contact));
}

/** Message d'erreur à afficher, ou null si le numéro est valide. */
export function erreurTelephone(contact: string): string | null {
  return estTelephoneValide(contact) ? null : MESSAGE_FORMAT_TELEPHONE;
}
