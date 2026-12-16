import { EnseignantEntity } from "../identity/entities/enseignant.entity.js";
import { EtudiantEntity } from "../identity/entities/etudiant.entity.js";
import { PersonnelAdministratifEntity } from "../identity/entities/personnel-administratif.entity.js";
import { AdministrateurEntity } from "../identity/entities/administrateur.entity.js";
import type { UtilisateurEntity } from "../identity/entities/utilisateur.entity.js";

/** Reproduit `lib/domain.ts::Role`. */
export type Role = "etudiant" | "enseignant" | "scolarite" | "direction" | "administrateur";

export const TOUS_LES_ROLES: readonly Role[] = ["etudiant", "enseignant", "scolarite", "direction", "administrateur"];

/**
 * Porte de `lib/server/contexte.ts::rolesDe` : le rôle n'est jamais stocké, toujours dérivé du type
 * d'utilisateur. Un enseignant peut cumuler un rôle administratif (`roleAdministratif`) sur le MÊME compte -
 * un utilisateur peut donc porter PLUSIEURS rôles à la fois, ce n'est pas un simple enum à valeur unique.
 */
export function deriverRoles(utilisateur: UtilisateurEntity): Role[] {
  if (utilisateur instanceof EtudiantEntity) return ["etudiant"];

  // Le super administrateur ne cumule rien : gérer les comptes ne donne aucun droit sur le métier.
  if (utilisateur instanceof AdministrateurEntity) return ["administrateur"];

  if (utilisateur instanceof PersonnelAdministratifEntity) {
    return [utilisateur.fonction === "Direction" ? "direction" : "scolarite"];
  }

  if (utilisateur instanceof EnseignantEntity) {
    const roles: Role[] = ["enseignant"];
    if (utilisateur.roleAdministratif === "Direction") roles.push("direction");
    else if (utilisateur.roleAdministratif === "Gestionnaire de scolarité") roles.push("scolarite");
    return roles;
  }

  throw new Error(`Type d'utilisateur non reconnu pour la dérivation des rôles : ${utilisateur.constructor.name}.`);
}
