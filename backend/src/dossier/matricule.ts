/**
 * Matricule étudiant au format du CFI-CIRAS, tel qu'il figure sur la carte d'étudiant : « 24LC05 », « 25RT45 ».
 *
 * - `24` : année d'entrée, les deux derniers chiffres de la fin de l'année académique (rentrée 2023-2024 → 24) ;
 * - `LC` : code de matricule de la classe d'entrée, deux lettres renseignées par la direction dans la structure
 *          académique (LA, LC : licence informatique ; AP : licence en administration publique (LAP) ; RT : réseaux et télécoms…) ;
 * - `05` : numéro d'ordre sur deux chiffres, compté par année et par code (24LA01 et 24LC01 coexistent).
 *
 * Attribué une seule fois, à la première inscription : l'étudiant le garde de la première à la dernière année.
 */
export const FORMAT_CODE_MATRICULE = /^[A-Z]{2}$/;

/** Matricule complet tel qu'imprimé sur la carte : préfixe (année + code) en groupe 1, numéro d'ordre en groupe 2. */
export const FORMAT_MATRICULE = /^(\d{2}[A-Z]{2})(\d{2,})$/;

/** « 24 lc 05 », « 25-RT-45 » → « 24LC05 », « 25RT45 » ; `null` si ce n'est pas un matricule de carte. */
export function lireMatricule(brut: string): string | null {
  const m = brut.replace(/[\s.\-_]/g, "").toUpperCase();
  return FORMAT_MATRICULE.test(m) ? m : null;
}

export function erreurPrefixeMatricule(classe: { nom: string; codeMatricule: string | null }): string | null {
  return classe.codeMatricule && FORMAT_CODE_MATRICULE.test(classe.codeMatricule)
    ? null
    : `La classe « ${classe.nom} » n'a pas de code de matricule : la direction doit le renseigner dans la structure académique.`;
}

/** « 24LC » : année d'entrée et code de la classe. Suppose `erreurPrefixeMatricule(classe) === null`. */
export function prefixeMatricule(annee: { dateFin: string }, classe: { codeMatricule: string | null }): string {
  return `${annee.dateFin.slice(2, 4)}${classe.codeMatricule}`;
}

/** Numéro d'ordre sur deux chiffres ; au-delà de 99 il s'allonge (24LC100) plutôt que de boucler. */
export function formaterMatricule(prefixe: string, numero: number): string {
  return `${prefixe}${String(numero).padStart(2, "0")}`;
}
