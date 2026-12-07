import { ajouterJours, dateISO, formatJour } from "./dates";
import type { MesUE, SeanceVue } from "./types";

/** Jours regardés pour annoncer la prochaine séance d'une classe (même horizon que la page web « Mes classes »). */
export const HORIZON_JOURS = 14;

/** Seuil sous lequel un étudiant est signalé (même seuil que l'assiduité, où son taux passe en rouge). */
export const SEUIL_ASSIDUITE = 75;

export type ClasseEnseignant = { id: string; nom: string; ues: { id: string; code: string; nom: string }[] };

/** Une entrée par classe, avec les UE que l'enseignant y assure, triées par nom. */
export function classesDe(ues: MesUE | null): ClasseEnseignant[] {
  const parId = new Map<string, ClasseEnseignant>();
  for (const m of ues ?? []) {
    for (const c of m.classes) {
      const classe = parId.get(c.id) ?? { id: c.id, nom: c.nom, ues: [] };
      classe.ues.push(m.ue);
      parId.set(c.id, classe);
    }
  }
  return [...parId.values()].sort((a, b) => a.nom.localeCompare(b.nom, "fr"));
}

/** Moment lisible d'une séance : « Aujourd'hui, 08:00-10:00 », « Mercredi 9 décembre, 10:15-12:15 ». */
export function quand(s: SeanceVue, aujourdhui = dateISO()): string {
  const jour = s.date === aujourdhui ? "Aujourd'hui" : s.date === ajouterJours(aujourdhui, 1) ? "Demain" : formatJour(s.date);
  return `${jour}, ${s.heureDebut}-${s.heureFin}`;
}

/** Séance encore à faire par l'enseignant : en cours, ou prévue et pas encore passée sans démarrage. */
export const estAFaire = (s: SeanceVue) => s.statut === "en_cours" || (s.statut === "prevue" && !s.nonAssuree);
