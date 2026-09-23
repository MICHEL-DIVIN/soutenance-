// Reproduit lib/domain.ts::NIVEAUX.
export const NIVEAUX = ["L1", "L2", "L3", "M1", "M2", "D1", "D2", "D3"] as const;
export type Niveau = (typeof NIVEAUX)[number];

export const JOURS = ["lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi"] as const;
export type Jour = (typeof JOURS)[number];

export const STATUT_EMPLOI_DU_TEMPS = ["brouillon", "publie"] as const;
export type StatutEmploiDuTemps = (typeof STATUT_EMPLOI_DU_TEMPS)[number];

export const STATUT_SEANCE = ["prevue", "en_cours", "effectuee", "annulee", "reportee"] as const;
export type StatutSeance = (typeof STATUT_SEANCE)[number];
