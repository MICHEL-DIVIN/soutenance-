import type { SignatureManuscrite } from "./signature";

// Copie des contrats de l'API (lib/domain.ts et lib/api-types.ts de l'application web) :
// l'application mobile est un projet Expo séparé, qui ne peut pas importer ces fichiers.

export type Role = "etudiant" | "enseignant" | "scolarite" | "direction" | "administrateur";
/** Plus de report de séance ni de remplaçant : une séance qui n'a pas lieu est annulée. */
export type StatutSeance = "prevue" | "en_cours" | "effectuee" | "annulee";
export type StatutPresence = "present" | "absent" | "absent_justifie";
export type ModeValidation = "automatique" | "automatique_differe" | "manuel";
export type StatutJustificatif = "en_attente" | "valide" | "refuse";
export type StatutSignature = "en_attente" | "signe" | "conteste";

export type ProfilSession = {
  id: string;
  type: "etudiant" | "enseignant" | "personnel";
  role: Role;
  nom: string;
  prenom: string;
  identifiant: string;
  matricule: string | null;
  /** `null` : étudiant inscrit sans téléphone, qui ne l'a pas encore renseigné (Mon compte > Téléphone). */
  contact: string | null;
  motDePasseAChanger: boolean;
  estDelegue: boolean;
  classeId: string | null;
  fonction: string | null;
};

export type SeanceVue = {
  id: string;
  date: string;
  heureDebut: string;
  heureFin: string;
  statut: StatutSeance;
  /** Toujours « prévue » après son heure de fin : personne ne l'a démarrée, l'enseignant n'a pas fait cours. */
  nonAssuree?: boolean;
  ue: { id: string; code: string; nom: string };
  classe: { id: string; nom: string };
  /** Salle de la classe : toutes ses séances y ont lieu. */
  /** Salle de la classe pour l'année ; `null` pour une classe itinérante ou sans salle attribuée. */
  salle: { id: string; nom: string } | null;
  /** Enseignant du créneau, qui assure la séance. */
  enseignant: { id: string; nom: string };
  titulaire: { id: string; nom: string };
  horodatageDemarrage: string | null;
  horodatageCloture: string | null;
  clotureAutomatique: boolean;
  fiche: { id: string; statut: StatutSignature } | null;
  nbInscrits: number;
  nbPresents: number;
  nbAbsents: number;
};

export type QRCourant = {
  seanceId: string;
  statut: StatutSeance;
  // Distribué une seule fois au démarrage/à chaque lecture (jamais stocké côté serveur) : permet au téléphone
  // du prof de continuer à générer le QR localement s'il perd le réseau (mode hors ligne, CU9).
  secretSeance: string | null;
  horodatageDemarrage: string | null;
  contenu: string | null;
  genereA: string | null;
  expireA: string | null;
  heureFin: string;
  nbPresents: number;
  nbInscrits: number;
};

export type LigneAppel = {
  etudiantId: string;
  nom: string;
  prenom: string;
  matricule: string;
  presence: { statut: StatutPresence; modeValidation: ModeValidation; sansTelephone: boolean; heureValidation: string; justificatif: StatutJustificatif | null } | null;
};

export type FeuilleAppel = { seance: SeanceVue; lignes: LigneAppel[] };

export type PresenceEtudiantVue = {
  id: string;
  seance: SeanceVue;
  statut: StatutPresence;
  modeValidation: ModeValidation;
  sansTelephone: boolean;
  heureValidation: string;
  motifJustificatif: string | null;
  /** Pièce principale (ancien champ) ; voir `fichiers` pour toutes les pièces du justificatif. */
  fichierJustificatif: string | null;
  fichiers?: { id: string; url: string }[];
  /** Motif écrit par la Scolarité quand elle refuse le justificatif. */
  motifRefus?: string | null;
  statutValidationJustificatif: StatutJustificatif | null;
  dateValidationJustificatif: string | null;
  /** RG24 : dépôts de justificatif encore possibles (3 au plus) et date limite du prochain dépôt. */
  depotsRestants?: number;
  justifiableJusquau?: string;
};

/** Contenu notionnel cité dans une fiche (le serveur écrit une ligne « • <titre> » par contenu coché dans `contenuTraite`). */
export type ContenuCite = { id: string; titre: string };

export type FicheVue = {
  id: string;
  seance: SeanceVue;
  /** Le délégué qui a rédigé la fiche (son mandat au bureau de la classe, côté serveur). */
  redacteur: { id: string; nom: string };
  /** La fiche est signée par l'enseignant qui a fait la séance, l'enseignant du créneau, c'est-à-dire
   * `seance.enseignant`. Facultatif : voir `signataireDe` (lib/contenus.ts). */
  signataire?: { id: string; nom: string } | null;
  /** Une ligne « • <titre> » par contenu notionnel coché, puis le texte libre. */
  contenuTraite: string;
  remarques: string;
  dateSaisie: string;
  dateSignature: string | null;
  statutSignature: StatutSignature;
  motifContestation: string | null;
  /** Contenus notionnels cités, déduits par le serveur des lignes « • <titre> » (voir `contenusDeFiche`). */
  contenus?: ContenuCite[];
  contenuIds?: string[];
  /** Signature manuscrite de l'enseignant et sa référence ; null tant que la fiche n'est pas signée. */
  signature: SignatureManuscrite | null;
  referenceSignature: string | null;
  /** RG27 : soumissions encore possibles (3 au plus) ; à 0, la fiche ne peut plus être contestée. */
  soumissionsRestantes?: number;
};

/** Contenu notionnel d'un ECUE (table `contenus_notionnels`). Un contenu peut se découper en sous-contenus
 * (`contenuParentId`, nul au premier niveau) ; `niveau` est sa profondeur (0 au premier niveau). Le serveur renvoie
 * les contenus dans l'ordre de lecture : chaque contenu suivi de ses sous-contenus. */
export type ContenuNotionnel = { id: string; ecueId: string; titre: string; objectifPedagogique: string; ordre: number; contenuParentId?: string | null; niveau?: number };

/** Semestre du catalogue (S1 à S10) : propre à une filière, un cycle et un niveau, et facultativement à un parcours
 * (`parcoursId` nul : commun à la filière). Les identifiants se lisent dans le référentiel : ne jamais les écrire en dur. */
export type SemestreCatalogue = { id: string; code?: string; libelle?: string; numero: number; type: "impair" | "pair"; filiereId?: string; cycleId?: string; parcoursId: string | null; niveauId: string | null };
/** Semestre du catalogue dans une année et ses dates (table `semestres_annees`) : `id` est celui de `semestres_annees`. */
export type SemestreAnnee = { id: string; semestreId: string; numero: number; parcoursId?: string | null; dateDebut: string; dateFin: string };

/** GET /referentiel. Seules les clés lues par l'application mobile sont typées. */
export type Referentiel = {
  cycles?: { id: string; nom: string; code?: string; nbAnnees?: number }[];
  filieres?: { id: string; nom: string; code: string }[];
  parcours?: { id: string; nom: string; code?: string; troncCommun?: boolean; filiereId: string; cycleId?: string | null }[];
  /** Catalogue fixe : ids "niv_L1" à "niv_M2", libellés « Licence 1 » à « Master 2 », ordre 1 à 5. */
  niveaux: { id: string; libelle: string; ordre: number }[];
  /** Semestres du catalogue (filtrer par filière, niveau et parcours). */
  semestres: SemestreCatalogue[];
  annees: { id: string; libelle: string; semestres: SemestreAnnee[] }[];
  /** UE du catalogue : un seul semestre, parcours facultatif, ouverte pour les années `anneeIds` ; l'ECUE se déroule
   * dans le semestre de son UE (RG3). */
  unites?: { id: string; nom: string; code: string; semestreId: string; parcoursId: string | null; anneeIds?: string[] }[];
  /** ECUE (table `ues`). */
  ues?: { id: string; nom: string; code: string; volumeHoraire: number; uniteId: string; titulaireId: string | null }[];
  contenus: ContenuNotionnel[];
  /** Classes du catalogue (références facultatives) ; la salle se lit dans la classe de l'année (`classesAnnees`). */
  classes: { id: string; nom: string; codeMatricule?: string | null; filiereId?: string | null; cycleId?: string | null; parcoursId: string | null; niveauId: string | null }[];
  classesAnnees?: { id: string; classeId: string; anneeId: string; salleId: string | null; libelle: string; effectifMax: number; itinerante: boolean }[];
  anneeCouranteId: string | null;
  aujourdhui: string;
};

export type CahierEntree = {
  seance: SeanceVue;
  fiche: { contenuTraite: string; remarques: string; dateSignature: string | null; contenus?: ContenuCite[]; contenuIds?: string[] } | null;
};

/** Un contenu notionnel sans sous-contenus est « traité » dès qu'une fiche signée de l'ECUE le cite ; un contenu
 * découpé (`decoupe`) l'est quand tous ses sous-contenus le sont (calcul du serveur). */
export type ContenuProgression = {
  id: string;
  contenuParentId?: string | null;
  niveau?: number;
  decoupe?: boolean;
  titre: string;
  objectifPedagogique: string;
  ordre: number;
  traite: boolean;
  /** Fiches signées qui citent ce contenu. */
  fiches: { id: string; date: string; classe: string }[];
};
export type ProgressionUE = {
  ue: { id: string; code: string; nom: string; volumeHoraire: number };
  classes: { id: string; nom: string }[];
  contenus: ContenuProgression[];
  taux: number;
  seancesEffectuees: number;
  heuresEffectuees: number;
  fichesSignees: number;
  fichesEnAttente: number;
  fichesContestees: number;
  seancesNonDocumentees: number;
};

export type MesUE = { ue: { id: string; code: string; nom: string; volumeHoraire: number }; titulaire: boolean; classes: { id: string; nom: string }[] }[];

export type AssiduiteCours = {
  seances: SeanceVue[];
  etudiants: {
    id: string;
    nom: string;
    prenom: string;
    matricule: string;
    cellules: Record<string, { statut: StatutPresence; mode: ModeValidation; sansTelephone: boolean; justificatif: StatutJustificatif | null } | null>;
    taux: number;
  }[];
};

export type Notification = { ton: "warning" | "danger" | "accent"; texte: string; lien: string; cle: string; lue: boolean; titre?: string; creeLe?: string };

/** État d'un SMS que l'API vient de provoquer : jamais son contenu (code de vérification, mot de passe temporaire). */
export type StatutEnvoiSms = "en_attente" | "envoye" | "echec" | "non_configure" | "bloque" | "simule";
export type EtatSms = { destinataire: string; statut: StatutEnvoiSms; erreur: string | null };

export const LIBELLE_STATUT_SEANCE: Record<StatutSeance, string> = {
  prevue: "Prévue",
  en_cours: "En cours",
  effectuee: "Effectuée",
  annulee: "Annulée",
};

export const LIBELLE_PRESENCE: Record<StatutPresence, string> = { present: "Présent", absent: "Absent", absent_justifie: "Justifiée" };
export const LIBELLE_JUSTIFICATIF: Record<StatutJustificatif, string> = { en_attente: "En attente", valide: "Validé", refuse: "Refusé" };
export const LIBELLE_SIGNATURE: Record<StatutSignature, string> = { en_attente: "À signer", signe: "Signée", conteste: "Contestée" };
