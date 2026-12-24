/**
 * CU2 - Proposer au délégué les contenus notionnels à cocher, d'après le texte libre de sa fiche.
 *
 * La proposition ne fait que pré-cocher des cases : le délégué la corrige, puis l'enseignant valide la fiche en la
 * signant. L'avancement reste donc calculé à partir des seules fiches signées, jamais deviné.
 * Le modèle de langage choisit parmi les contenus de l'ECUE ; s'il ne répond pas, un rapprochement par mots-clés
 * (titre et objectif pédagogique) prend le relais. Fonctions pures, sans base de données.
 */

export type ContenuPropose = { id: string; titre: string; objectifPedagogique?: string | null };

/** Consigne du modèle de langage : il ne choisit que des identifiants de la liste et n'en invente aucun. */
export const CONSIGNE_SUGGESTION = [
  "Tu aides le délégué d'une classe à remplir la fiche d'une séance de cours.",
  "Tu reçois en JSON le texte qu'il a écrit (champ texte) et la liste des contenus notionnels du cours (id, titre, objectif).",
  "Réponds uniquement par un objet JSON de la forme {\"contenuIds\": [\"...\"]} : les identifiants des contenus que le texte dit clairement avoir été traités pendant la séance.",
  "N'utilise que des identifiants de la liste fournie. En cas de doute sur un contenu, ne le propose pas. Si aucun contenu ne correspond, renvoie une liste vide.",
].join(" ");

const MOTS_VIDES = new Set([
  "avec", "dans", "pour", "sans", "sous", "leur", "leurs", "cette", "ces", "des", "les", "une", "aux", "par", "sur", "est",
  "sont", "nous", "vous", "ils", "elles", "avons", "vu", "fait", "faire", "cours", "seance", "séance", "partie", "chapitre",
  "introduction", "notion", "notions", "base", "bases", "exercice", "exercices", "application", "applications",
]);

/** Mots significatifs d'un texte : minuscules, sans accents, au moins quatre lettres, mots vides retirés. */
export function motsCles(texte: string): Set<string> {
  const mots = (texte ?? "")
    .toLocaleLowerCase("fr")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .split(/[^a-z0-9]+/)
    .filter((m) => m.length >= 4 && !MOTS_VIDES.has(m));
  // Pluriel simple ramené au singulier (« boucles » et « boucle » se rejoignent).
  return new Set(mots.map((m) => (m.length > 4 && m.endsWith("s") ? m.slice(0, -1) : m)));
}

/** Repli sans modèle : un contenu est proposé si au moins un mot significatif de son titre figure dans le texte
 * (ou deux mots de son objectif pédagogique). Ordre du programme conservé. */
export function suggererParMotsCles(texte: string, contenus: ContenuPropose[]): string[] {
  const motsTexte = motsCles(texte);
  if (motsTexte.size === 0) return [];
  const communs = (s: string) => [...motsCles(s)].filter((m) => motsTexte.has(m)).length;
  return contenus.filter((c) => communs(c.titre) >= 1 || communs(c.objectifPedagogique ?? "") >= 2).map((c) => c.id);
}

/** Réponse du modèle ramenée aux seuls identifiants connus, sans doublon, dans l'ordre du programme ; `null` si la
 * réponse est illisible (l'appelant se rabat alors sur les mots-clés). */
export function validerSuggestionModele(reponse: unknown, contenus: ContenuPropose[]): string[] | null {
  if (!reponse || typeof reponse !== "object") return null;
  const ids = (reponse as { contenuIds?: unknown }).contenuIds;
  if (!Array.isArray(ids)) return null;
  const voulus = new Set(ids.filter((x): x is string => typeof x === "string"));
  return contenus.filter((c) => voulus.has(c.id)).map((c) => c.id);
}
