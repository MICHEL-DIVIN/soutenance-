import type { UtilisateurEntity } from "./entities/utilisateur.entity.js";
import { EnseignantEntity } from "./entities/enseignant.entity.js";
import { EtudiantEntity } from "./entities/etudiant.entity.js";
import { PersonnelAdministratifEntity } from "./entities/personnel-administratif.entity.js";
import { AdministrateurEntity } from "./entities/administrateur.entity.js";
import { deriverRoles, type Role } from "../auth/roles.js";

export type TypeUtilisateur = "etudiant" | "enseignant" | "personnel" | "administrateur";

/**
 * Porte `ProfilSession` de `lib/domain.ts` - jamais de hash ni de donnée serveur-only. `estDelegue`/`classeId`
 * dépendent de l'inscription et du bureau de classe de l'année en cours : calculés par `AuthService`
 * (`situationEtudiant`) et passés ici ; valeur neutre pour un enseignant ou un membre du personnel.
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
  /** Classe de l'année en cours (modèle du CFI) : celle que portent l'inscription, l'emploi du temps et le bureau. */
  classeAnneeId: string | null;
  fonction: string | null;
};

export type SituationEtudiant = { estDelegue: boolean; classeId: string | null; classeAnneeId: string | null };

export function profilDe(utilisateur: UtilisateurEntity, situation: SituationEtudiant = { estDelegue: false, classeId: null, classeAnneeId: null }): ProfilSession {
  const roles = deriverRoles(utilisateur);
  return {
    id: utilisateur.id,
    type: typeDe(utilisateur),
    role: roles[0],
    nom: utilisateur.nom,
    prenom: utilisateur.prenom,
    identifiant: utilisateur.identifiant,
    matricule: utilisateur instanceof EtudiantEntity || utilisateur instanceof EnseignantEntity ? utilisateur.matricule : null,
    contact: utilisateur.contact,
    motDePasseAChanger: utilisateur.motDePasseAChanger,
    estDelegue: situation.estDelegue,
    classeId: situation.classeId,
    classeAnneeId: situation.classeAnneeId,
    fonction: utilisateur instanceof PersonnelAdministratifEntity ? utilisateur.fonction : null,
  };
}

export function typeDe(utilisateur: UtilisateurEntity): TypeUtilisateur {
  if (utilisateur instanceof EtudiantEntity) return "etudiant";
  if (utilisateur instanceof EnseignantEntity) return "enseignant";
  if (utilisateur instanceof AdministrateurEntity) return "administrateur";
  return "personnel";
}
