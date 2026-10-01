import type { Cycle, Niveau, Referentiel } from "./types";

// Copie de web/lib/lmd.ts : l'application mobile est un projet Expo séparé, qui ne peut pas importer ce
// fichier (voir la note en tête de lib/types.ts).

const CYCLE_PAR_NIVEAU: Record<Niveau, Cycle> = { L1: "licence", L2: "licence", L3: "licence", M1: "master", M2: "master", D1: "master", D2: "master", D3: "master" };
export function cycleDuNiveau(niveau: Niveau): Cycle {
  return CYCLE_PAR_NIVEAU[niveau];
}

/** Numéro LMD du 1er semestre de chaque niveau (le 2e est `+1`) : L1→S1/S2, L2→S3/S4, L3→S5/S6, M1→S7/S8,
 * M2→S9/S10. Le doctorat (D1-D3) n'a pas de numérotation semestrielle standard en LMD : `null`. */
const BASE_SEMESTRE_LMD: Partial<Record<Niveau, number>> = { L1: 1, L2: 3, L3: 5, M1: 7, M2: 9 };

export function numeroSemestreLmd(niveau: Niveau, ordre: 1 | 2): number | null {
  const base = BASE_SEMESTRE_LMD[niveau];
  return base === undefined ? null : base + (ordre - 1);
}

/** Étiquette prête à afficher — « S5 » pour un L3 sur le semestre d'ordre 1, ou `null` pour un doctorat. */
export function libelleSemestreLmd(niveau: Niveau, ordre: 1 | 2): string | null {
  const n = numeroSemestreLmd(niveau, ordre);
  return n === null ? null : `S${n}`;
}

/** Semestre en cours dans un cycle donné (licence ou master) : en cours en priorité, sinon le plus proche à
 * venir, sinon le premier connu — jamais `referentiel.semestreCourantId` seul, qui peut pointer vers l'autre
 * cycle (licences et masters ont des calendriers distincts, voir `Referentiel.semestres`). */
export function semestreCourantDuCycle(referentiel: Pick<Referentiel, "semestres" | "aujourdhui">, cycle: Cycle) {
  const duCycle = referentiel.semestres.filter((s) => s.cycle === cycle);
  const enCours = duCycle.find((s) => s.dateDebut <= referentiel.aujourdhui && referentiel.aujourdhui <= s.dateFin);
  if (enCours) return enCours;
  const avenir = duCycle.filter((s) => s.dateDebut > referentiel.aujourdhui).sort((a, b) => (a.dateDebut > b.dateDebut ? 1 : -1));
  return avenir[0] ?? duCycle[0] ?? null;
}

/** Pour un enseignant, dont les classes peuvent relever des deux cycles à la fois (une UE de licence ET une
 * UE de master) : début de la période « ce semestre » à utiliser pour ses propres statistiques (« mes séances
 * effectuées »), assez tôt pour ne rater les séances d'aucun des deux calendriers — jamais le début d'un seul
 * cycle choisi arbitrairement, qui exclurait à tort les séances de l'autre. */
export function debutPeriodeTousCycles(referentiel: Pick<Referentiel, "semestres" | "aujourdhui">): string | undefined {
  const debuts = (["licence", "master"] as const).map((c) => semestreCourantDuCycle(referentiel, c)?.dateDebut).filter((d): d is string => Boolean(d));
  return debuts.length ? debuts.reduce((a, b) => (a < b ? a : b)) : undefined;
}
