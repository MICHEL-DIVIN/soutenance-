import type { SignatureManuscrite } from "./signature";

// Copie des contrats de l'API (lib/domain.ts et lib/api-types.ts de l'application web) :
// l'application mobile est un projet Expo séparé, qui ne peut pas importer ces fichiers.

export type Role = "etudiant" | "enseignant" | "scolarite" | "direction";
export type StatutSeance = "prevue" | "en_cours" | "effectuee" | "annulee" | "reportee";
export type StatutPresence = "present" | "absent" | "absent_justifie";
export type ModeValidation = "automatique" | "automatique_differe" | "manuel";
export type StatutJustificatif = "en_attente" | "valide" | "refuse";
export type StatutSignature = "en_attente" | "signe" | "conteste";
export type Niveau = "L1" | "L2" | "L3" | "M1" | "M2" | "D1" | "D2" | "D3";
/** CIRAS : les licences (L1/L2/L3) partagent un calendrier de semestre, les masters (M1/M2) le leur - voir
 * `lib/lmd.ts`. */
export type Cycle = "licence" | "master";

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
  salle: { id: string; nom: string; exceptionnelle: boolean };
  enseignant: { id: string; nom: string };
  titulaire: { id: string; nom: string };
  remplacant: { id: string; nom: string } | null;
  reportDe: { id: string; date: string; heureDebut: string } | null;
  reporteeVers: { id: string; date: string; heureDebut: string } | null;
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
  // du prof de continuer à générer le QR localement s'il perd le réseau (mode hors ligne, CU18).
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

export type FicheVue = {
  id: string;
  seance: SeanceVue;
  redacteur: { id: string; nom: string };
  signataire: { id: string; nom: string };
  contenuTraite: string;
  remarques: string;
  dateSaisie: string;
  dateSignature: string | null;
  statutSignature: StatutSignature;
  motifContestation: string | null;
  chapitres: { id: string; titre: string }[];
  /** Signature manuscrite de l'enseignant et sa référence ; null tant que la fiche n'est pas signée. */
  signature: SignatureManuscrite | null;
  referenceSignature: string | null;
  /** RG27 : soumissions encore possibles (3 au plus) ; à 0, la fiche ne peut plus être contestée. */
  soumissionsRestantes?: number;
};

export type Chapitre = { id: string; ueId: string; parentId: string | null; titre: string; objectifPedagogique: string; ordre: number };

export type Referentiel = {
  chapitres: Chapitre[];
  classes: { id: string; nom: string; niveau: Niveau }[];
  annees: { id: string; libelle: string }[];
  anneeCouranteId: string | null;
  aujourdhui: string;
  semestreCourantId: string | null;
  /** `ordre` : 1er ou 2e semestre DU CYCLE - voir `lib/lmd.ts`. */
  semestres: { id: string; libelle: string; cycle: Cycle; ordre: 1 | 2; dateDebut: string; dateFin: string }[];
};

export type CahierEntree = {
  seance: SeanceVue;
  fiche: { contenuTraite: string; remarques: string; dateSignature: string | null; chapitres: { id: string; titre: string }[] } | null;
};

export type StatutProgression = "non_commence" | "en_cours" | "termine";
export type ChapitreProgression = {
  id: string;
  titre: string;
  objectifPedagogique: string;
  ordre: number;
  statut: StatutProgression;
  fiches: { id: string; date: string; classe: string }[];
  sousChapitres: ChapitreProgression[];
};
export type ProgressionUE = {
  ue: { id: string; code: string; nom: string; volumeHoraire: number };
  classes: { id: string; nom: string }[];
  chapitres: ChapitreProgression[];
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
  reportee: "Reportée",
};

export const LIBELLE_PRESENCE: Record<StatutPresence, string> = { present: "Présent", absent: "Absent", absent_justifie: "Justifiée" };
export const LIBELLE_JUSTIFICATIF: Record<StatutJustificatif, string> = { en_attente: "En attente", valide: "Validé", refuse: "Refusé" };
export const LIBELLE_SIGNATURE: Record<StatutSignature, string> = { en_attente: "À signer", signe: "Signée", conteste: "Contestée" };
