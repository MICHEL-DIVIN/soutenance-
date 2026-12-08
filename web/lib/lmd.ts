import type { Cycle, Niveau, Semestre } from "./domain";

/** Reproduit `cycleDuNiveau` côté backend (`planification/entities/enums.ts`) : licences (L1/L2/L3) partagent
 * un calendrier, masters (M1/M2) le leur - le doctorat suit par défaut celui des masters (le plus proche ici,
 * non précisé par CIRAS). */
const CYCLE_PAR_NIVEAU: Record<Niveau, Cycle> = { L1: "licence", L2: "licence", L3: "licence", M1: "master", M2: "master", D1: "master", D2: "master", D3: "master" };
export function cycleDuNiveau(niveau: Niveau): Cycle {
  return CYCLE_PAR_NIVEAU[niveau];
}

/**
 * Numéro LMD du 1er semestre de chaque niveau (le 2e est `+1`) : L1→S1/S2, L2→S3/S4, L3→S5/S6, M1→S7/S8,
 * M2→S9/S10 - la numérotation suit la progression cumulée dans le cursus, elle ne repart jamais à 1 chaque
 * année (contrairement à `Semestre.ordre`, qui lui ne dépend QUE de l'année). Le doctorat (D1-D3) n'a pas de
 * numérotation semestrielle standard en LMD (années de recherche, pas de S11+) : volontairement `null`.
 */
const BASE_SEMESTRE_LMD: Partial<Record<Niveau, number>> = { L1: 1, L2: 3, L3: 5, M1: 7, M2: 9 };

/** `null` si `niveau` n'a pas de numéro LMD standard (doctorat) - l'appelant doit alors se rabattre sur
 * `semestre.libelle` seul plutôt que d'inventer un numéro. */
export function numeroSemestreLmd(niveau: Niveau, semestre: Pick<Semestre, "ordre">): number | null {
  const base = BASE_SEMESTRE_LMD[niveau];
  return base === undefined ? null : base + (semestre.ordre - 1);
}

/** Étiquette prête à afficher - « S5 » pour un L3 sur le semestre d'ordre 1, ou `null` pour un doctorat. */
export function libelleSemestreLmd(niveau: Niveau, semestre: Pick<Semestre, "ordre">): string | null {
  const n = numeroSemestreLmd(niveau, semestre);
  return n === null ? null : `S${n}`;
}

/** Semestres de la maquette, comme à l'école : S1…S6 en licence, S7…S10 en master. */
export const NUMEROS_SEMESTRE_LMD = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10] as const;

/** Niveau qui suit le semestre `n` : S1/S2 → L1, S5/S6 → L3, S7/S8 → M1… */
export function niveauDuSemestreLmd(n: number): Niveau {
  return (["L1", "L2", "L3", "M1", "M2"] as const)[Math.floor((n - 1) / 2)];
}

/** Options « S5 · L3 » pour un sélecteur de semestre d'UE. */
export const OPTIONS_SEMESTRE_LMD = NUMEROS_SEMESTRE_LMD.map((n) => ({ value: String(n), label: `S${n} · ${niveauDuSemestreLmd(n)}` }));

/** Nom d'une période du calendrier avec les semestres qu'elle porte : la 1re période des licences fait
 * tourner S1, S3 et S5 en même temps ; la 2e, S2, S4 et S6 ; côté master, S7/S9 puis S8/S10. */
export function nomSemestre(s: Pick<Semestre, "cycle" | "ordre">): string {
  const numeros = s.cycle === "licence" ? [1, 3, 5] : [7, 9];
  return numeros.map((n) => `S${n + s.ordre - 1}`).join(" · ");
}

/** Libellé d'une UE dans une liste de choix : « S5 · Réseaux », ou le nom seul si l'UE n'a pas encore de semestre. */
export function libelleUe(u: { nom: string; semestreLmd?: number | null }): string {
  return u.semestreLmd ? `S${u.semestreLmd} · ${u.nom}` : u.nom;
}

/** Ordre des listes d'UE : par semestre (S1 d'abord, sans semestre à la fin), puis par nom. */
export function trierUes<T extends { nom: string; semestreLmd?: number | null }>(ues: T[]): T[] {
  return [...ues].sort((a, b) => (a.semestreLmd ?? 99) - (b.semestreLmd ?? 99) || a.nom.localeCompare(b.nom, "fr"));
}
