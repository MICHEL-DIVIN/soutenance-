/** Espaces de début et de fin retirés, suites d'espaces (tabulations, retours à la ligne) réduites à un seul. */
export function nettoyerTexte(texte: string): string {
  return texte.replace(/\s+/g, " ").trim();
}

/**
 * Clé de comparaison d'un libellé : minuscules, sans accents, tout ce qui n'est ni lettre ni chiffre devient
 * « _ ». « Génie Logiciel », « genie-logiciel » et « GENIE  LOGICIEL » ont la même clé : c'est la règle des
 * doublons de la structure académique, et celle qui retrouve une classe par son nom à l'import.
 */
export function normaliserLibelle(texte: string): string {
  return texte
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
}
