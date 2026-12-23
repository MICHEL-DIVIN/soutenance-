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

/** Structure LMD (RG1) : un cycle (Licence, Master) regroupe des filières ; une filière se décline en parcours ;
 * un parcours couvre un ou plusieurs niveaux (Licence 1 à Master 2). */
export type Cycle = { id: string; nom: string };
export type Filiere = { id: string; nom: string; code: string; cycleId: string };
/** `niveauIds` : niveaux couverts par le parcours (table parcours_niveaux). */
export type Parcours = { id: string; nom: string; troncCommun: boolean; filiereId: string; niveauIds: string[] };

/** Catalogue fixe des niveaux (« niv_L1 » à « niv_M2 », libellés « Licence 1 » à « Master 2 », ordre 1 à 5). */
export type Niveau = { id: string; libelle: string; ordre: number };

/** Catalogue fixe des semestres S1 à S10 ; `niveauId` : niveau d'ordre ceil(numero / 2). */
export type TypeSemestre = "impair" | "pair";
export type Semestre = { id: string; numero: number; type: TypeSemestre; niveauId: string };

/** Un semestre du catalogue dans une année académique, avec ses dates (table semestres_annees). */
export type SemestreAnnee = { id: string; anneeId?: string; semestreId: string; numero: number; dateDebut: string; dateFin: string };

/** Classe = un parcours à un niveau (le niveau doit être couvert par le parcours). `codeMatricule` : code
 * repris dans les matricules des étudiants de la classe. */
export type Classe = { id: string; nom: string; codeMatricule?: string | null; parcoursId: string; niveauId: string };

/** ECUE (élément constitutif d'une UE) : ce qu'on planifie et enseigne. Le type garde son nom technique
 * d'origine, `UE`, comme la table `ues` de la base. Il se déroule dans le semestre de son UE (RG3). */
export type UE = {
  id: string;
  nom: string;
  code: string;
  volumeHoraire: number;
  titulaireId: string | null;
  /** UE qui regroupe cet ECUE. */
  uniteId: string;
};

/** Unité d'enseignement : regroupe un ou plusieurs ECUE ; rattachée à un parcours, une année et un seul semestre (RG3). */
export type UniteEnseignement = {
  id: string;
  nom: string;
  code: string;
  parcoursId: string;
  anneeId: string;
  semestreId: string;
};

/** Contenu notionnel d'un ECUE : une notion du programme, à la place que lui donne `ordre`. */
export type ContenuNotionnel = {
  id: string;
  ecueId: string;
  titre: string;
  objectifPedagogique: string;
  ordre: number;
};

export type AnneeAcademique = { id: string; libelle: string; dateDebut: string; dateFin: string };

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
  /** Bornes posées lors d'un changement d'enseignant en cours de semestre (sinon tout le semestre). */
  valableDu?: string | null;
  valableAu?: string | null;
};

export type StatutSeance = "prevue" | "en_cours" | "effectuee" | "annulee";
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
  /** Mandat (bureau de classe) du délégué qui a rédigé la fiche. */
  redacteurId: string;
  contenuTraite: string;
  dateSaisie: string;
  remarques: string;
  dateSignature: string | null;
  statutSignature: StatutSignature;
  motifContestation: string | null;
  /** Contenus notionnels cochés, déduits des lignes « • titre » du contenu traité. */
  contenuIds: string[];
  /** Tracé manuscrit de l'enseignant (CU3) et empreinte qui le lie au contenu signé ; absents des fiches signées avant la signature manuscrite. */
  signature?: SignatureManuscrite | null;
  empreinteSignature?: string | null;
};

export type RoleBureau = "delegue" | "sous_delegue";
/** Mandat d'un élu : son inscription donne l'étudiant, l'année et la classe. */
export type BureauDeClasse = {
  id: string;
  inscriptionId: string;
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
