export const STATUT_INSCRIPTION = ["actif", "redoublant", "transfere", "abandonne"] as const;
export type StatutInscription = (typeof STATUT_INSCRIPTION)[number];

/** Colonne texte libre côté base (pas d'enum Postgres, changement de schéma non nécessaire) - le contrôle se
 * fait ici, à l'entrée. « Mère »/« Père » sont uniques par étudiant (voir EtudiantsService) ; « Tuteur » ne
 * l'est pas, une même famille pouvant avoir plusieurs tuteurs légaux. */
export const LIENS_FILIATION = ["Mère", "Père", "Tuteur"] as const;
export type LienFiliation = (typeof LIENS_FILIATION)[number];
export const LIENS_FILIATION_UNIQUES: readonly LienFiliation[] = ["Mère", "Père"];
