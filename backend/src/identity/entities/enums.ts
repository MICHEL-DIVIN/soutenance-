// Reproduisent les unions de lib/domain.ts (StatutCompte, FonctionAdministrative) en énumérations Postgres.

export const STATUT_COMPTE = ["en_attente_activation", "actif", "suspendu"] as const;
export type StatutCompte = (typeof STATUT_COMPTE)[number];

export const FONCTION_ADMINISTRATIVE = ["Gestionnaire de scolarité", "Direction"] as const;
export type FonctionAdministrative = (typeof FONCTION_ADMINISTRATIVE)[number];
