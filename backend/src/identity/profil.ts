import type { UtilisateurEntity } from "./entities/utilisateur.entity.js";
import { EnseignantEntity } from "./entities/enseignant.entity.js";
import { EtudiantEntity } from "./entities/etudiant.entity.js";
import { PersonnelAdministratifEntity } from "./entities/personnel-administratif.entity.js";
import { deriverRoles, type Role } from "../auth/roles.js";

export type TypeUtilisateur = "etudiant" | "enseignant" | "personnel";

/**
 * Porte `ProfilSession` de `lib/domain.ts` — jamais de hash ni de donnée serveur-only. `estDelegue`/`classeId`
 * ne peuvent être calculés qu'une fois `Inscription`/`BureauDeClasse` disponibles (module Dossier, phase
 * suivante) : renvoyés à leur valeur neutre pour l'instant, à compléter sans changer la forme du DTO.
 */
export type ProfilSession = {
  id: string;
  type: TypeUtilisateur;
  role: Role;
  nom: string;
  prenom: string;
  identifiant: string;
  matricule: string | null;
  contact: string | null;
  motDePasseAChanger: boolean;
  estDelegue: boolean;
  classeId: string | null;
  fonction: string | null;
};

export function profilDe(utilisateur: UtilisateurEntity): ProfilSession {
  const roles = deriverRoles(utilisateur);
  return {
    id: utilisateur.id,
    type: utilisateur instanceof EtudiantEntity ? "etudiant" : utilisateur instanceof EnseignantEntity ? "enseignant" : "personnel",
    role: roles[0],
    nom: utilisateur.nom,
    prenom: utilisateur.prenom,
    identifiant: utilisateur.identifiant,
    matricule: utilisateur instanceof EtudiantEntity || utilisateur instanceof EnseignantEntity ? utilisateur.matricule : null,
    contact: utilisateur.contact,
    motDePasseAChanger: utilisateur.motDePasseAChanger,
    estDelegue: false,
    classeId: null,
    fonction: utilisateur instanceof PersonnelAdministratifEntity ? utilisateur.fonction : null,
  };
}
