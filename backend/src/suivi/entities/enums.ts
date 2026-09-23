export const STATUT_SIGNATURE = ["en_attente", "signe", "conteste"] as const;
export type StatutSignature = (typeof STATUT_SIGNATURE)[number];
