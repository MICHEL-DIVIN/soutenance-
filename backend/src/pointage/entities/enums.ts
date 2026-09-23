export const STATUT_PRESENCE = ["present", "absent", "absent_justifie"] as const;
export type StatutPresence = (typeof STATUT_PRESENCE)[number];

export const MODE_VALIDATION = ["automatique", "manuel", "automatique_differe"] as const;
export type ModeValidation = (typeof MODE_VALIDATION)[number];

export const STATUT_JUSTIFICATIF = ["en_attente", "valide", "refuse"] as const;
export type StatutJustificatif = (typeof STATUT_JUSTIFICATIF)[number];
