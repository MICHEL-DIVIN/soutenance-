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

type Noeud = { id: string; titre: string; ordre: number; contenuParentId?: string | null };

/** Programme dans l'ordre de lecture : chaque contenu suivi de ses sous-contenus, avec sa profondeur `niveau`.
 * Un contenu dont le parent est absent revient au premier niveau ; une boucle éventuelle est coupée. */
export function ordonnerEnArbre<T extends Noeud>(contenus: T[]): (T & { niveau: number })[] {
  const ids = new Set(contenus.map((c) => c.id));
  const enfants = new Map<string | null, T[]>();
  for (const c of contenus) {
    const parent = c.contenuParentId && ids.has(c.contenuParentId) && c.contenuParentId !== c.id ? c.contenuParentId : null;
    enfants.set(parent, [...(enfants.get(parent) ?? []), c]);
  }
  const tri = (a: T, b: T) => a.ordre - b.ordre || a.titre.localeCompare(b.titre, "fr");
  const sortie: (T & { niveau: number })[] = [];
  const vus = new Set<string>();
  const parcourir = (parent: string | null, niveau: number) => {
    for (const c of [...(enfants.get(parent) ?? [])].sort(tri)) {
      if (vus.has(c.id)) continue;
      vus.add(c.id);
      sortie.push({ ...c, niveau });
      parcourir(c.id, niveau + 1);
    }
  };
  parcourir(null, 0);
  for (const c of contenus) if (!vus.has(c.id)) { vus.add(c.id); sortie.push({ ...c, niveau: 0 }); }
  return sortie;
}

/** Identifiants des contenus découpés (qui ont au moins un sous-contenu dans la liste) : ils ne se cochent pas. */
export function contenusDecoupes(contenus: { id: string; contenuParentId?: string | null }[]): Set<string> {
  const ids = new Set(contenus.map((c) => c.id));
  return new Set(contenus.map((c) => c.contenuParentId).filter((p): p is string => !!p && ids.has(p)));
}

/** Contenus notionnels d'un ECUE, dans l'ordre du programme (chaque contenu suivi de ses sous-contenus). */
export const contenusDeEcue = (contenus: ContenuNotionnel[] | undefined, ecueId: string | undefined) =>
  ordonnerEnArbre((contenus ?? []).filter((c) => c.ecueId === ecueId));

/** Sous-contenus directs d'un contenu découpé, traités et au total. */
export function sousContenusTraites(contenus: ContenuProgression[], parentId: string): { traites: number; total: number } {
  const sous = contenus.filter((c) => c.contenuParentId === parentId);
  return { traites: sous.filter((c) => c.traite).length, total: sous.length };
}

/** L'enseignant qui signe : celui qui a fait la séance, l'enseignant du créneau. */
export const signataireDe = (fiche: Pick<FicheVue, "seance" | "signataire">) => fiche.signataire ?? fiche.seance.enseignant;

type ContenuBrut = Partial<ContenuProgression> & { statut?: string; sousChapitres?: ContenuBrut[] };

/** Progression reçue de l'API ramenée à une liste plate de contenus notionnels, traités ou non. Accepte `contenus`
 * (contrat) et, par prudence pendant la transition, l'ancienne clé `chapitres` avec un `statut`. */
export function normaliserProgression(brute: ProgressionUE | null | undefined): ProgressionUE | null {
  if (!brute) return null;
  const source = brute as ProgressionUE & { chapitres?: ContenuBrut[] };
  const liste: ContenuBrut[] = (source.contenus as ContenuBrut[] | undefined) ?? source.chapitres ?? [];
  const aplatir = (l: ContenuBrut[]): ContenuBrut[] => l.flatMap((c) => (c.sousChapitres?.length ? aplatir(c.sousChapitres) : [c]));
  const plats: ContenuProgression[] = aplatir(liste).map((c, i) => ({
    id: String(c.id ?? i),
    contenuParentId: c.contenuParentId ?? null,
    titre: c.titre ?? "",
    objectifPedagogique: c.objectifPedagogique ?? "",
    ordre: c.ordre ?? i + 1,
    traite: c.traite ?? (c.statut === "termine" || c.statut === "traite"),
    fiches: c.fiches ?? [],
  }));
  // Ordre de lecture (chaque contenu suivi de ses sous-contenus) ; `decoupe` recalculé si le serveur ne l'envoie pas.
  const decoupes = contenusDecoupes(plats);
  const parId = new Map(aplatir(liste).map((c, i) => [String(c.id ?? i), c]));
  const contenus = ordonnerEnArbre(plats).map((c) => ({ ...c, decoupe: parId.get(c.id)?.decoupe ?? decoupes.has(c.id) }));
  return { ...source, contenus };
}
