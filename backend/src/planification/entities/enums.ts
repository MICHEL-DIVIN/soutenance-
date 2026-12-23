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

