export const STATUT_INSCRIPTION = ["actif", "redoublant", "transfere", "abandonne"] as const;
export type StatutInscription = (typeof STATUT_INSCRIPTION)[number];
