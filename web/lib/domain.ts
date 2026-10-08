// Types du modèle de classes CIRAS (18 classes), partagés entre l'API et le web.

export type StatutCompte = "en_attente_activation" | "actif" | "suspendu";
export type TypeUtilisateur = "etudiant" | "enseignant" | "personnel";
export type FonctionAdministrative = "Gestionnaire de scolarité" | "Direction";

type UtilisateurBase = {
  id: string;
  identifiant: string;
  nom: string;
  prenom: string;
  contact: string;
  dernierAcces: string | null;
  statutCompte: StatutCompte;
  identifiantAppareil: string | null;
  motDePasseAChanger: boolean;
};

export type Enseignant = UtilisateurBase & {
  type: "enseignant";
  matricule: string;
  specialite: string;
  roleAdministratif: string | null;
};

export type Etudiant = UtilisateurBase & {
  type: "etudiant";
  matricule: string;
  dateNaissance: string;
};

export type PersonnelAdministratif = UtilisateurBase & {
  type: "personnel";
  fonction: FonctionAdministrative;
};

export type Utilisateur = Enseignant | Etudiant | PersonnelAdministratif;

export type Parent = {
  id: string;
  nom: string;
  prenom: string;
  contact: string;
  lienFiliation: string;
  etudiantIds: string[];
};

export type Departement = { id: string; nom: string; code: string };

export type Niveau = "L1" | "L2" | "L3" | "M1" | "M2" | "D1" | "D2" | "D3";
export const NIVEAUX: Niveau[] = ["L1", "L2", "L3", "M1", "M2", "D1", "D2", "D3"];

export type Classe = { id: string; nom: string; filiere: string; niveau: Niveau; departementId: string };

export type UE = {
  id: string;
  nom: string;
  code: string;
  volumeHoraire: number;
  departementId: string;
  titulaireId: string | null;
};

export type Chapitre = {
  id: string;
  ueId: string;
  parentId: string | null;
  titre: string;
  objectifPedagogique: string;
  ordre: number;
};

export type AnneeAcademique = { id: string; libelle: string; dateDebut: string; dateFin: string };
export type Semestre = { id: string; anneeId: string; libelle: string; dateDebut: string; dateFin: string };

export type StatutInscription = "actif" | "redoublant" | "transfere" | "abandonne";
export type Inscription = {
  id: string;
  etudiantId: string;
  classeId: string;
  anneeId: string;
  dateInscription: string;
  statut: StatutInscription;
};

export type Jour = "lundi" | "mardi" | "mercredi" | "jeudi" | "vendredi" | "samedi";
export const JOURS: Jour[] = ["lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi"];

export type StatutEmploiDuTemps = "brouillon" | "publie";
export type EmploiDuTemps = {
  id: string;
  jour: Jour;
  heureDebut: string;
  heureFin: string;
  statut: StatutEmploiDuTemps;
  ueId: string;
  enseignantId: string;
  classeId: string;
  salleId: string;
  semestreId: string;
};

export type StatutSeance = "prevue" | "en_cours" | "effectuee" | "annulee" | "reportee";
export type Seance = {
  id: string;
  emploiDuTempsId: string;
  date: string;
  heureDebut: string;
  heureFin: string;
  statut: StatutSeance;
  horodatageDemarrage: string | null;
  horodatageCloture: string | null;
  codeQRCourant: string | null;
  qrGenereA: string | null;
  remplacantId: string | null;
  salleId: string | null;
  reportDeId: string | null;
};

export type Salle = { id: string; nom: string; capacite: number; batiment: string };

export type StatutPresence = "present" | "absent" | "absent_justifie";
export type ModeValidation = "automatique" | "manuel";
export type StatutJustificatif = "en_attente" | "valide" | "refuse";
export type Presence = {
  id: string;
  seanceId: string;
  etudiantId: string;
  statut: StatutPresence;
  heureValidation: string;
  modeValidation: ModeValidation;
  /** Coché par l'enseignant lors d'une saisie de secours (CU6) : l'étudiant n'a pas de téléphone pour scanner. */
  sansTelephone: boolean;
  motifJustificatif: string | null;
  fichierJustificatif: string | null;
  dateValidationJustificatif: string | null;
  statutValidationJustificatif: StatutJustificatif | null;
};

import type { SignatureManuscrite } from "./signature";

export type StatutSignature = "en_attente" | "signe" | "conteste";
export type FicheDeCours = {
  id: string;
  seanceId: string;
  redacteurId: string;
  signataireId: string;
  contenuTraite: string;
  dateSaisie: string;
  remarques: string;
  dateSignature: string | null;
  statutSignature: StatutSignature;
  motifContestation: string | null;
  chapitreIds: string[];
  /** Tracé manuscrit de l'enseignant (CU7) et empreinte qui le lie au contenu signé ; absents des fiches signées avant la signature manuscrite. */
  signature?: SignatureManuscrite | null;
  empreinteSignature?: string | null;
};

export type RoleBureau = "delegue" | "sous_delegue";
export type BureauDeClasse = {
  id: string;
  classeId: string;
  anneeId: string;
  etudiantId: string;
  role: RoleBureau;
  dateElection: string;
};

// Rôles applicatifs (acteurs du modèle des cas d'utilisation), dérivés des classes.
export type Role = "etudiant" | "enseignant" | "scolarite" | "direction";

export const ROLE_ESPACE: Record<Role, string> = {
  etudiant: "/etudiant",
  enseignant: "/enseignant",
  scolarite: "/scolarite",
  direction: "/direction",
};

export const ROLE_LIBELLE: Record<Role, string> = {
  etudiant: "Étudiant",
  enseignant: "Enseignant",
  scolarite: "Gestionnaire de scolarité",
  direction: "Direction pédagogique",
};

export const LIBELLE_STATUT_COMPTE: Record<StatutCompte, string> = {
  en_attente_activation: "En attente d'activation",
  actif: "Actif",
  suspendu: "Suspendu",
};

export const LIBELLE_STATUT_SEANCE: Record<StatutSeance, string> = {
  prevue: "Prévue",
  en_cours: "En cours",
  effectuee: "Effectuée",
  annulee: "Annulée",
  reportee: "Reportée",
};

export const LIBELLE_STATUT_PRESENCE: Record<StatutPresence, string> = {
  present: "Présent",
  absent: "Absent",
  absent_justifie: "Absence justifiée",
};

export const LIBELLE_JUSTIFICATIF: Record<StatutJustificatif, string> = {
  en_attente: "En attente",
  valide: "Validé",
  refuse: "Refusé",
};

export const LIBELLE_SIGNATURE: Record<StatutSignature, string> = {
  en_attente: "En attente de signature",
  signe: "Signée",
  conteste: "Contestée",
};

export const LIBELLE_INSCRIPTION: Record<StatutInscription, string> = {
  actif: "Actif",
  redoublant: "Redoublant",
  transfere: "Transféré",
  abandonne: "Abandonné",
};

export const LIBELLE_ROLE_BUREAU: Record<RoleBureau, string> = {
  delegue: "Délégué",
  sous_delegue: "Sous-délégué",
};

/** Profil public renvoyé au client : jamais de hash ni de code. */
export type ProfilSession = {
  id: string;
  type: TypeUtilisateur;
  role: Role;
  nom: string;
  prenom: string;
  identifiant: string;
  matricule: string | null;
  /** `null` : étudiant inscrit sans téléphone, qui ne l'a pas encore renseigné. */
  contact: string | null;
  motDePasseAChanger: boolean;
  estDelegue: boolean;
  classeId: string | null;
  fonction: string | null;
};
