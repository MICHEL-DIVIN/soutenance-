import type { ContenuCite, ContenuNotionnel, ContenuProgression, FicheVue, ProgressionUE } from "./types";

// Contenus notionnels d'un ECUE et fiche de cours.
//
// Contrat : le délégué coche les contenus notionnels de l'ECUE et écrit un texte libre ; l'API reçoit `contenuIds`
// et `contenuTraite`, et enregistre dans `contenuTraite` une ligne « • <titre> » par contenu coché, suivie du texte
// libre. Un contenu est « traité » si une fiche signée de l'ECUE contient sa ligne (sans casse ni espaces de bord).

const PUCE = /^\s*•\s*(.+?)\s*$/;

/** Clé de comparaison d'un titre : sans casse ni espaces de bord, comme le serveur. */
export const cleTitre = (titre: string) => titre.trim().toLocaleLowerCase("fr");

/** Sépare les lignes « • <titre> » (contenus cochés) du texte libre de la fiche. */
export function analyserContenuTraite(texte: string): { titres: string[]; texteLibre: string } {
  const titres: string[] = [];
  const libres: string[] = [];
  for (const ligne of (texte ?? "").split(/\r?\n/)) {
    const m = ligne.match(PUCE);
    if (m) titres.push(m[1]);
    else libres.push(ligne);
  }
  return { titres, texteLibre: libres.join("\n").trim() };
}

/** Contenus notionnels cités par une fiche : ceux que renvoie le serveur, sinon ceux lus dans les lignes « • ». */
export function contenusDeFiche(fiche: { contenuTraite: string; contenus?: ContenuCite[] }): ContenuCite[] {
  if (fiche.contenus?.length) return fiche.contenus;
  return analyserContenuTraite(fiche.contenuTraite).titres.map((titre) => ({ id: titre, titre }));
}

/** Texte libre de la fiche, sans les lignes des contenus cochés (affichées à part, en pastilles). */
export const texteLibreDeFiche = (fiche: { contenuTraite: string }) => analyserContenuTraite(fiche.contenuTraite).texteLibre;

/** Contenus déjà cochés d'une fiche à corriger, parmi ceux de l'ECUE : `contenuIds` du serveur, sinon par titre. */
export function selectionDeFiche(fiche: Pick<FicheVue, "contenuTraite" | "contenus" | "contenuIds">, contenusEcue: ContenuNotionnel[]): string[] {
  const connus = new Set(contenusEcue.map((c) => c.id));
  const ids = fiche.contenuIds ?? fiche.contenus?.map((c) => c.id);
  if (ids?.length) return ids.filter((id) => connus.has(id));
  const titres = new Set(analyserContenuTraite(fiche.contenuTraite).titres.map(cleTitre));
  return contenusEcue.filter((c) => titres.has(cleTitre(c.titre))).map((c) => c.id);
}

/** Contenus notionnels d'un ECUE, dans l'ordre du programme. */
export const contenusDeEcue = (contenus: ContenuNotionnel[] | undefined, ecueId: string | undefined) =>
  (contenus ?? []).filter((c) => c.ecueId === ecueId).sort((a, b) => a.ordre - b.ordre || a.titre.localeCompare(b.titre, "fr"));

/** L'enseignant qui signe : celui qui a fait la séance (le remplaçant s'il existe, sinon l'enseignant du créneau). */
export const signataireDe = (fiche: Pick<FicheVue, "seance" | "signataire">) => fiche.signataire ?? fiche.seance.remplacant ?? fiche.seance.enseignant;

type ContenuBrut = Partial<ContenuProgression> & { statut?: string; sousChapitres?: ContenuBrut[] };

/** Progression reçue de l'API ramenée à une liste plate de contenus notionnels, traités ou non. Accepte `contenus`
 * (contrat) et, par prudence pendant la transition, l'ancienne clé `chapitres` avec un `statut`. */
export function normaliserProgression(brute: ProgressionUE | null | undefined): ProgressionUE | null {
  if (!brute) return null;
  const source = brute as ProgressionUE & { chapitres?: ContenuBrut[] };
  const liste: ContenuBrut[] = (source.contenus as ContenuBrut[] | undefined) ?? source.chapitres ?? [];
  const aplatir = (l: ContenuBrut[]): ContenuBrut[] => l.flatMap((c) => (c.sousChapitres?.length ? aplatir(c.sousChapitres) : [c]));
  const contenus: ContenuProgression[] = aplatir(liste)
    .map((c, i) => ({
      id: String(c.id ?? i),
      titre: c.titre ?? "",
      objectifPedagogique: c.objectifPedagogique ?? "",
      ordre: c.ordre ?? i + 1,
      traite: c.traite ?? (c.statut === "termine" || c.statut === "traite"),
      fiches: c.fiches ?? [],
    }))
    .sort((a, b) => a.ordre - b.ordre);
  return { ...source, contenus };
}
