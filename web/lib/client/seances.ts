import type { SeanceVue } from "@/lib/api-types";
import { dateHeure, dateISO } from "@/lib/dates";

const TOLERANCE_MS = 30 * 60_000;

/** Même règle que l'API (CU23) : le jour même, à partir de 30 minutes avant le début et avant la fin. */
export function peutDemarrer(seance: SeanceVue, maintenant = new Date()): boolean {
  if (seance.statut !== "prevue" || seance.date !== dateISO(maintenant)) return false;
  const debut = dateHeure(seance.date, seance.heureDebut).getTime();
  const fin = dateHeure(seance.date, seance.heureFin).getTime();
  return maintenant.getTime() >= debut - TOLERANCE_MS && maintenant.getTime() < fin;
}

/** CU6 / CU19 : saisie de secours pendant la séance ou dans les 24 h suivant sa clôture. */
export function saisieOuverte(seance: SeanceVue, maintenant = new Date()): boolean {
  if (seance.statut === "en_cours") return true;
  if (seance.statut !== "effectuee" || !seance.horodatageCloture) return false;
  return maintenant.getTime() - new Date(seance.horodatageCloture).getTime() <= 24 * 3600_000;
}
