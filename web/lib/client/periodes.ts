import type { Referentiel } from "@/lib/api-types";
import { ajouterJours } from "@/lib/dates";
import { semestresDates } from "@/lib/lmd";

export type Periode = { du: string; au: string };

type Bornee = { dateDebut: string; dateFin: string };

/** Une période ne déborde jamais sur l'avenir : rien n'a encore été pointé après aujourd'hui. */
function jusquaAujourdhui(p: Bornee, aujourdhui: string): Periode {
  return { du: p.dateDebut, au: p.dateFin < aujourdhui ? p.dateFin : aujourdhui };
}

/**
 * Période affichée par défaut sur les écrans de suivi : le semestre en cours (du début à aujourd'hui). Entre deux
 * semestres, le dernier semestre terminé - jamais le prochain, qui commencerait après aujourd'hui et laisserait
 * l'écran vide. Les semestres d'une année n'ont pas tous les mêmes dates : on prend le plus tôt des semestres en
 * cours, pour ne rater les séances d'aucun d'eux. À défaut de semestre, l'année en cours, puis les 30 derniers jours.
 */
export function periodeParDefaut(referentiel: Pick<Referentiel, "semestres" | "annees" | "anneeCouranteId" | "aujourdhui">): Periode {
  const { aujourdhui } = referentiel;
  const dates = semestresDates(referentiel);
  const enCours = dates.filter((s) => s.dateDebut <= aujourdhui && aujourdhui <= s.dateFin).sort((a, b) => a.dateDebut.localeCompare(b.dateDebut));
  if (enCours[0]) return jusquaAujourdhui(enCours[0], aujourdhui);
  const termine = dates.filter((s) => s.dateFin < aujourdhui).sort((a, b) => b.dateFin.localeCompare(a.dateFin))[0];
  if (termine) return jusquaAujourdhui(termine, aujourdhui);
  const annee = referentiel.annees.find((a) => a.id === referentiel.anneeCouranteId);
  if (annee) return jusquaAujourdhui(annee, aujourdhui);
  return { du: ajouterJours(aujourdhui, -30), au: aujourdhui };
}

/** Période d'une année ou d'un semestre choisi dans les filtres (coupée à aujourd'hui pour l'année en cours). */
export const periodeDe = (p: Bornee, aujourdhui: string): Periode => (p.dateDebut > aujourdhui ? { du: p.dateDebut, au: p.dateFin } : jusquaAujourdhui(p, aujourdhui));

/** Début de l'année académique qui contient une date (ou la plus proche avant), pour retrouver l'année d'une période. */
export function anneeDe(referentiel: Pick<Referentiel, "annees">, date: string) {
  return (
    referentiel.annees.find((a) => a.dateDebut <= date && date <= a.dateFin) ??
    [...referentiel.annees].filter((a) => a.dateDebut <= date).sort((a, b) => b.dateDebut.localeCompare(a.dateDebut))[0] ??
    null
  );
}
