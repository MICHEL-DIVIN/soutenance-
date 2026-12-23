/**
 * Contenu traité d'une fiche de cours. Le serveur écrit une ligne « • titre » par contenu notionnel coché, puis le
 * texte libre du délégué. Les contenus cochés s'affichent déjà en pastilles : à l'écran, on ne reprend que le texte
 * libre, sans répéter ces lignes.
 */
const PUCE = "•";

/** Texte libre d'un contenu traité, sans les lignes « • titre » des contenus notionnels cochés. */
export function texteLibre(contenuTraite: string): string {
  return contenuTraite
    .split(/\r?\n/)
    .filter((ligne) => !ligne.trimStart().startsWith(PUCE))
    .join("\n")
    .trim();
}
