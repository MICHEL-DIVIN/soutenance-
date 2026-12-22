// Types du modèle de classes CIRAS (18 classes), partagés entre l'API et le web.

export type StatutCompte = "en_attente_activation" | "actif" | "suspendu";
export type TypeUtilisateur = "etudiant" | "enseignant" | "personnel" | "administrateur";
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

/** `chefId` : chef de département, un enseignant rattaché à ce département (information seulement). */
export type Departement = { id: string; nom: string; code: string; chefId?: string | null };

export type Niveau = "L1" | "L2" | "L3" | "M1" | "M2";
export const NIVEAUX: Niveau[] = ["L1", "L2", "L3", "M1", "M2"];
/** Libellé affiché d'un niveau : « Licence 1 » pour L1, « Master 2 » pour M2. */
export const LIBELLE_NIVEAU: Record<Niveau, string> = { L1: "Licence 1", L2: "Licence 2", L3: "Licence 3", M1: "Master 1", M2: "Master 2" };

/** `codeMatricule` : ancien code filière des matricules (« 24LC05 » : LC), conservé en base ; plus saisi, l'application n'attribuant jamais de matricule. */
export type Classe = { id: string; nom: string; filiere: string; niveau: Niveau; departementId: string; codeMatricule?: string | null };

/** ECUE (élément constitutif d'une UE) : ce qu'on planifie et enseigne. Le type garde son nom technique
 * d'origine, `UE`, comme la table `ues` de la base. */
export type UE = {
  id: string;
  nom: string;
  code: string;
  volumeHoraire: number;
  /** S1…S10 de la maquette LMD ; `null` : ECUE pas encore classé. */
  semestreLmd?: number | null;
  departementId: string;
  titulaireId: string | null;
  /** UE qui regroupe cet ECUE (RG3) ; `null` : ECUE pas encore rangé. */
  uniteId?: string | null;
};

/** Unité d'enseignement : regroupe un ou plusieurs ECUE (RG3). */
export type UniteEnseignement = {
  id: string;
  nom: string;
  code: string;
  departementId: string;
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
/** CIRAS : les licences (L1/L2/L3) partagent un calendrier, les masters (M1/M2) ont le leur - deux `cycle`
 * distincts par année. `ordre` : 1er ou 2e semestre DU CYCLE - sert à dériver le numéro LMD par niveau, voir
 * `lib/lmd.ts`. */
export type Cycle = "licence" | "master";
export type Semestre = { id: string; anneeId: string; libelle: string; cycle: Cycle; ordre: 1 | 2; dateDebut: string; dateFin: string };

/** Calendrier académique institutionnel (congés, sessions d'examens, conseils pédagogiques,
 * soutenances, concours d'entrée...), distinct de l'emploi du temps par classe. */
export const TYPES_EVENEMENT_ACADEMIQUE = ["conge", "session_examens", "session_rattrapage", "soutenances", "conseil_pedagogique", "concours_entree", "resultats", "autre"] as const;
export type TypeEvenementAcademique = (typeof TYPES_EVENEMENT_ACADEMIQUE)[number];
export const LIBELLE_TYPE_EVENEMENT: Record<TypeEvenementAcademique, string> = {
  conge: "Congé",
  session_examens: "Session d'examens",
  session_rattrapage: "Session de rattrapage",
  soutenances: "Soutenances",
  conseil_pedagogique: "Conseil pédagogique",
  concours_entree: "Concours d'entrée",
  resultats: "Publication des résultats",
  autre: "Autre",
};
/** Un congé ou une session d'examens/rattrapage suspend les cours des classes concernées ; les autres types
 * sont informatifs. Dérivé du type, jamais stocké séparément - voir `enums.ts` côté backend. */
export const TYPES_SUSPENDANT_COURS: readonly TypeEvenementAcademique[] = ["conge", "session_examens", "session_rattrapage"];

export type PariteSemestre = "impairs" | "pairs";
export type EvenementAcademique = {
  id: string;
  anneeId: string;
  type: TypeEvenementAcademique;
  libelle: string;
  dateDebut: string;
  dateFin: string;
  /** `null` = concerne tout le monde (congé, conseil pédagogique, concours...). */
  semestresConcernes: PariteSemestre | null;
};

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
  /** Bornes posées lors d'un changement d'enseignant en cours de semestre (sinon tout le semestre). */
  valableDu?: string | null;
  valableAu?: string | null;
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
export type ModeValidation = "automatique" | "automatique_differe" | "manuel";
export type StatutJustificatif = "en_attente" | "valide" | "refuse";
export type Presence = {
  id: string;
  seanceId: string;
  etudiantId: string;
  statut: StatutPresence;
  heureValidation: string;
  modeValidation: ModeValidation;
  /** Coché par l'enseignant lors d'une saisie de secours (CU11) : l'étudiant n'a pas de téléphone pour scanner. */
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
  /** Tracé manuscrit de l'enseignant (CU3) et empreinte qui le lie au contenu signé ; absents des fiches signées avant la signature manuscrite. */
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
export type Role = "etudiant" | "enseignant" | "scolarite" | "direction" | "administrateur";

export const ROLE_ESPACE: Record<Role, string> = {
  etudiant: "/etudiant",
  enseignant: "/enseignant",
  scolarite: "/scolarite",
  direction: "/direction",
  administrateur: "/administration",
};

export const ROLE_LIBELLE: Record<Role, string> = {
  etudiant: "Étudiant",
  enseignant: "Enseignant",
  scolarite: "Division de la scolarité et des examens",
  direction: "Division des affaires pédagogiques",
  administrateur: "Administrateur",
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
