/** Type d'un semestre du catalogue : impair (S1, S3…, 1er semestre d'un niveau) ou pair (S2, S4…). */
export const TYPES_SEMESTRE = ["impair", "pair"] as const;
export type TypeSemestre = (typeof TYPES_SEMESTRE)[number];

export const JOURS = ["lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi"] as const;
export type Jour = (typeof JOURS)[number];

export const STATUT_EMPLOI_DU_TEMPS = ["brouillon", "publie"] as const;
export type StatutEmploiDuTemps = (typeof STATUT_EMPLOI_DU_TEMPS)[number];

/** Plus de statut « reportee » : le report de séance a été retiré (seule l'annulation reste). */
export const STATUT_SEANCE = ["prevue", "en_cours", "effectuee", "annulee"] as const;
export type StatutSeance = (typeof STATUT_SEANCE)[number];

/**
 * Calendrier académique institutionnel (congés, sessions d'examens, conseils pédagogiques,
 * soutenances, concours d'entrée...) : distinct de l'emploi du temps (créneaux par classe). Basé sur un
 * calendrier réel du CFI-CIRAS (2025-2026).
 */
export const TYPES_EVENEMENT_ACADEMIQUE = ["conge", "session_examens", "session_rattrapage", "soutenances", "conseil_pedagogique", "concours_entree", "resultats", "autre"] as const;
export type TypeEvenementAcademique = (typeof TYPES_EVENEMENT_ACADEMIQUE)[number];

/** Un congé ou une session d'examens/rattrapage suspend les cours pour les classes concernées - les autres
 * types (soutenances, conseil pédagogique, résultats, concours) sont informatifs, sans effet sur l'emploi du
 * temps. Dérivé du type plutôt que stocké séparément : jamais de désynchronisation possible entre les deux. */
const TYPES_SUSPENDANT_COURS: ReadonlySet<TypeEvenementAcademique> = new Set(["conge", "session_examens", "session_rattrapage"]);
export function suspendLesCours(type: TypeEvenementAcademique): boolean {
  return TYPES_SUSPENDANT_COURS.has(type);
}

/**
 * Comme au CFI-CIRAS : une session d'examens/rattrapage/résultats concerne soit les semestres impairs
 * (S1/S3/S5 - 1er semestre de chaque année de licence), soit les pairs (S2/S4/S6) - jamais les deux à la
 * fois. `null` = concerne tout le monde (congé, conseil pédagogique, concours d'entrée).
 */
export const PARITES_SEMESTRE = ["impairs", "pairs"] as const;
export type PariteSemestre = (typeof PARITES_SEMESTRE)[number];
