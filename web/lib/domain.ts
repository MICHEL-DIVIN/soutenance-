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

/** Structure académique (modèle v7) : catalogue de cycles, filières, parcours (d'une filière, d'un cycle
 * facultatif), semestres, classes, UE, ECUE et salles ; chaque élément porte un commentaire et un état `actif`. */
type ChampsCatalogue = { commentaire?: string | null; actif?: boolean };
export type Cycle = { id: string; nom: string; code: string; nbAnnees: number } & ChampsCatalogue;
export type Filiere = { id: string; nom: string; code: string } & ChampsCatalogue;
export type Parcours = {
  id: string;
  nom: string;
  code: string;
  troncCommun: boolean;
  filiereId: string;
  cycleId: string | null;
} & ChampsCatalogue;

/** Catalogue fixe des niveaux (« niv_L1 » à « niv_M2 », libellés « Licence 1 » à « Master 2 », ordre 1 à 5). */
export type Niveau = { id: string; libelle: string; ordre: number };

/** Semestre du catalogue (numéro 1 à 10, du niveau d'ordre ceil(numero / 2)) : une filière, un cycle, un niveau et,
 * facultatif, un parcours. Les identifiants se lisent dans le référentiel : ne jamais les écrire en dur. */
export type TypeSemestre = "impair" | "pair";
export type Semestre = {
  id: string;
  code: string;
  libelle: string;
  numero: number;
  type: TypeSemestre;
  actif?: boolean;
  filiereId: string;
  cycleId: string;
  niveauId: string;
  parcoursId: string | null;
};

/** Un semestre du catalogue dans une année académique, avec ses dates (table semestres_annees). */
export type SemestreAnnee = {
  id: string;
  anneeId?: string;
  semestreId: string;
  numero: number;
  code?: string;
  parcoursId?: string | null;
  filiereId?: string;
  niveauId?: string;
  ouvert?: boolean;
  dateDebut: string;
  dateFin: string;
};

/** Classe du catalogue : filière, cycle, niveau et parcours facultatifs (libellés recopiés). `codeMatricule` : code
 * repris dans les matricules des étudiants de la classe. La salle se choisit pour chaque année (classe de l'année). */
export type Classe = {
  id: string;
  nom: string;
  codeMatricule?: string | null;
  filiereId: string | null;
  cycleId: string | null;
  niveauId: string | null;
  parcoursId: string | null;
  libelleNiveau?: string | null;
  libelleFiliere?: string | null;
  libelleCycle?: string | null;
  libelleParcours?: string | null;
} & ChampsCatalogue;

/** Classe ouverte pour une année (table classes_annees) : sa salle, son effectif, itinérante ou non. Les inscriptions,
 * l'emploi du temps et le bureau de classe s'y rattachent. */
export type ClasseAnnee = {
  id: string;
  classeId: string;
  anneeId: string;
  salleId: string | null;
  libelle: string;
  effectifMax: number;
  itinerante: boolean;
  actif: boolean;
};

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
  nbCredits?: number;
  coef?: number;
  notePlancher?: number | null;
} & ChampsCatalogue;

/** Unité d'enseignement du catalogue : un seul semestre (qui donne sa filière, son cycle et son niveau), un parcours
 * facultatif, des crédits ; `anneeIds` : années où elle est ouverte (table ues_annees). */
export type UniteEnseignement = {
  id: string;
  nom: string;
  code: string;
  semestreId: string;
  filiereId: string;
  cycleId: string;
  niveauId: string;
  parcoursId: string | null;
  nbCredits: number;
  creditsDisponibles: number;
  anneeIds: string[];
} & ChampsCatalogue;

/** UE ouverte pour une année (table ues_annees). */
export type UeAnnee = { id: string; uniteId: string; anneeId: string; nbCredits: number; creditsDisponibles: number; reconduite: boolean };

/** Contenu notionnel d'un ECUE : une notion du programme, à la place que lui donne `ordre`. */
export type ContenuNotionnel = {
  id: string;
  ecueId: string;
  /** Contenu dont celui-ci est un sous-contenu ; vide au premier niveau. */
  contenuParentId?: string | null;
  /** Profondeur dans le programme, donnée par le serveur (0 au premier niveau). */
  niveau?: number;
  titre: string;
  objectifPedagogique: string;
  ordre: number;
};

export type AnneeAcademique = { id: string; libelle: string; dateDebut: string; dateFin: string; enCours?: boolean; reconductible?: boolean };

export type StatutInscription = "actif" | "redoublant" | "transfere" | "abandonne";
export type Inscription = {
  id: string;
  etudiantId: string;
  classeAnneeId: string;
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
};

export type Salle = { id: string; code: string; nom: string; capacite: number } & ChampsCatalogue;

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
/** Mandat d'un élu, rattaché à l'étudiant ; son inscription de l'année de l'élection donne la classe. */
export type BureauDeClasse = {
  id: string;
  etudiantId: string;
  inscriptionId: string;
  /** Classe de l'année où siège l'élu. */
  classeAnneeId?: string;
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
  /** Classe de l'année en cours (modèle v7). */
  classeAnneeId?: string | null;
  fonction: string | null;
};
