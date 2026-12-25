import type {
  AnneeAcademique,
  Classe,
  ClasseAnnee,
  ContenuNotionnel,
  Cycle,
  EmploiDuTemps,
  Filiere,
  Niveau,
  Parcours,
  SemestreAnnee,
  ModeValidation,
  Role,
  RoleBureau,
  Salle,
  Semestre,
  StatutCompte,
  StatutInscription,
  StatutJustificatif,
  StatutPresence,
  StatutSeance,
  StatutSignature,
  UE,
  UniteEnseignement,
  UeAnnee,
} from "./domain";
import type { SignatureManuscrite } from "./signature";

export type Ref = { id: string; libelle: string };

export type EnseignantRef = { id: string; nom: string; prenom: string; matricule: string; specialite: string; statutCompte: StatutCompte };

export type CompteEnseignantVue = EnseignantRef & { identifiant: string; contact: string; roleAdministratif: string | null; identifiantAppareil: string | null };

/** Une année du référentiel, avec ses semestres datés (table semestres_annees). */
export type AnneeReferentiel = AnneeAcademique & { semestres: SemestreAnnee[] };

export type Referentiel = {
  cycles: Cycle[];
  filieres: Filiere[];
  parcours: Parcours[];
  /** Catalogue fixe : Licence 1 à Master 2. */
  niveaux: Niveau[];
  /** Semestres du catalogue (filtrer par `parcoursId`, `filiereId` et `numero`). Les dates sont dans `annees[].semestres`. */
  semestres: Semestre[];
  annees: AnneeReferentiel[];
  classes: Classe[];
  /** Classes ouvertes pour une année (salle, effectif). */
  classesAnnees: ClasseAnnee[];
  unites: UniteEnseignement[];
  /** UE ouvertes pour une année. */
  unitesAnnees: UeAnnee[];
  ues: UE[];
  /** Contenus notionnels des ECUE (aussi lisibles ECUE par ECUE : GET /contenus?ecueId=). */
  contenus?: ContenuNotionnel[];
  salles: Salle[];
  enseignants: EnseignantRef[];
  anneeCouranteId: string | null;
  /** Semestre de l'année en cours aujourd'hui (identifiant de semestres_annees), et tous ceux en cours. */
  semestreCourantId?: string | null;
  semestresCourantsIds?: string[];
  aujourdhui: string;
};

export type SeanceVue = {
  id: string;
  emploiDuTempsId: string;
  date: string;
  heureDebut: string;
  heureFin: string;
  statut: StatutSeance;
  /** Toujours « prévue » après son heure de fin : personne ne l'a démarrée, l'enseignant n'a pas fait cours. */
  nonAssuree?: boolean;
  ue: { id: string; code: string; nom: string };
  /** `id` : classe du catalogue ; `classeAnneeId` : sa classe de l'année ; `nom` : libellé de la classe de l'année. */
  classe: { id: string; nom: string; classeAnneeId?: string };
  anneeId?: string;
  /** Salle de la classe pour l'année (absente si la classe est itinérante). */
  salle: { id: string; nom: string } | null;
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

/** `anneeId` est celle de la classe de l'année du créneau ; `semestreId` est le semestre de l'UE de l'ECUE
 * (`semestreIds` : le même, en liste). `salleId` et `salle` sont ceux de la classe pour l'année. */
export type CreneauVue = EmploiDuTemps & {
  classeAnneeId: string;
  classeId: string;
  anneeId?: string;
  semestreId?: string;
  semestreIds?: string[];
  salleId: string | null;
  ue: { id: string; code: string; nom: string; uniteId?: string };
  classe: { id: string; nom: string; classeAnneeId?: string };
  salle: { id: string; nom: string; capacite: number } | null;
  enseignant: { id: string; nom: string };
};

export type QRCourant = {
  seanceId: string;
  statut: StatutSeance;
  // Distribué une seule fois au démarrage/à chaque lecture (jamais stocké côté serveur) : permet à l'appareil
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
  /** Pièce principale (ancien champ à pièce unique) ; voir `fichiers` pour toutes les pièces. */
  fichierJustificatif: string | null;
  /** Pièces du justificatif, dans l'ordre de dépôt. */
  fichiers: PieceVue[];
  statutValidationJustificatif: StatutJustificatif | null;
  dateValidationJustificatif: string | null;
  /** Motif écrit par la Scolarité quand elle refuse le justificatif. */
  motifRefus: string | null;
  /** RG24 : dépôts de justificatif encore possibles (3 au plus) et date limite du prochain dépôt. */
  depotsRestants?: number;
  justifiableJusquau?: string;
};

/** Une pièce d'un justificatif : `url` est un chemin de l'API (à passer à `urlApi`), jamais une adresse de stockage. */
export type PieceVue = { id: string; url: string };

export type JustificatifVue = {
  presenceId: string;
  etudiant: { id: string; nom: string; prenom: string; matricule: string };
  classe: string;
  seance: { id: string; date: string; heureDebut: string; heureFin: string; ue: string };
  motif: string;
  fichier: string | null;
  fichiers: PieceVue[];
  statut: StatutJustificatif;
  motifRefus: string | null;
  dateValidation: string | null;
};

export type FicheVue = {
  id: string;
  seance: SeanceVue;
  /** Délégué qui a rédigé la fiche, et son mandat de bureau de classe (`mandatId`). */
  redacteur: { id: string; nom: string; role?: string; mandatId?: string };
  /** Enseignant qui a fait la séance : l’enseignant du créneau. */
  signataire: { id: string; nom: string };
  contenuTraite: string;
  remarques: string;
  dateSaisie: string;
  dateSignature: string | null;
  statutSignature: StatutSignature;
  motifContestation: string | null;
  /** Texte libre du délégué, sans les lignes « • titre » des contenus cochés. */
  texteLibre?: string;
  contenuIds?: string[];
  /** Contenus notionnels cochés (déduits des lignes « • titre » du contenu traité). */
  contenus: { id: string; titre: string }[];
  /** Signature manuscrite de l'enseignant et sa référence (empreinte abrégée) ; null tant que la fiche n'est pas signée. */
  signature: SignatureManuscrite | null;
  referenceSignature: string | null;
  /** RG27 : soumissions encore possibles (3 au plus) ; à 0, la fiche ne peut plus être contestée. */
  soumissionsRestantes?: number;
};

export type StatutProgression = "non_commence" | "en_cours" | "termine";

/** Un contenu notionnel est « traité » (`termine`) dès qu’une fiche signée de l’ECUE contient sa ligne « • titre ». */
export type ContenuProgression = {
  id: string;
  /** Contenu dont celui-ci est un sous-contenu ; `null` au premier niveau. */
  contenuParentId?: string | null;
  /** Profondeur dans le programme (0 au premier niveau). */
  niveau?: number;
  /** Vrai si le contenu a des sous-contenus : il est traité quand tous le sont. */
  decoupe?: boolean;
  titre: string;
  objectifPedagogique: string;
  ordre: number;
  statut: StatutProgression;
  traite: boolean;
  fiches: { id: string; date: string; classe: string }[];
};

export type ProgressionUE = {
  ue: { id: string; code: string; nom: string; volumeHoraire: number };
  classes: { id: string; nom: string }[];
  contenus: ContenuProgression[];
  /** Avancement horaire (en %) : heures des séances à fiche signée sur le volume horaire. */
  taux: number;
  /** Part des contenus notionnels traités (en %). */
  tauxContenus: number;
  heuresSignees: number;
  contenusTraites: number;
  contenusTotal: number;
  seancesEffectuees: number;
  heuresEffectuees: number;
  fichesSignees: number;
  fichesEnAttente: number;
  fichesContestees: number;
  seancesNonDocumentees: number;
};

export type CahierEntree = {
  seance: SeanceVue;
  fiche: { contenuTraite: string; texteLibre?: string; remarques: string; dateSignature: string | null; contenus: { id: string; titre: string }[] } | null;
};

export type LigneAvancement = {
  classe: { id: string; nom: string; niveau?: string; classeAnneeId?: string; anneeId?: string };
  ue: { id: string; code: string; nom: string; volumeHoraire: number };
  enseignant: string;
  /** Avancement horaire (en %), d'après les seules fiches signées. */
  taux: number;
  /** Part des contenus notionnels traités (en %). */
  tauxContenus: number;
  heuresEffectuees: number;
  heuresSignees: number;
  contenusTraites: number;
  contenusNonTraites: number;
  contenusTotal: number;
  seancesEffectuees: number;
  seancesNonDocumentees: number;
  fichesEnAttente: number;
  fichesContestees: number;
};

export type ChargeEnseignant = {
  enseignant: EnseignantRef;
  ues: { id: string; code: string; nom: string; volumeHoraire: number; uniteId: string; semestreIds?: string[]; semestreId: string | null; numeroSemestre: number | null }[];
  volumePrevu: number;
  heuresHebdo: number;
  heuresHebdoProvisoires: number;
  creneaux: CreneauVue[];
};

export type EtudiantVue = {
  id: string;
  matricule: string;
  nom: string;
  prenom: string;
  /** `null` : importé d'une liste de la Scolarité qui ne la donne pas, à compléter. */
  dateNaissance: string | null;
  /** `null` : inscrit sans téléphone (liste de la secrétaire), numéro à compléter. */
  contact: string | null;
  statutCompte: StatutCompte;
  dernierAcces: string | null;
  appareilAssocie: boolean;
  /** Photo d'identité déposée par la Scolarité (lue sur `GET /etudiants/:id/photo`). */
  aPhoto: boolean;
  inscription: { id: string; classeAnneeId?: string; classeId: string; anneeId?: string; classe: string; statut: StatutInscription; dateInscription: string } | null;
  parents: { id: string; nom: string; prenom: string; contact: string; lienFiliation: string }[];
};

/** Adoption de l'application par classe (année en cours) - `GET /comptes-etudiants/adoption`. */
export type AdoptionClasse = { classeId: string; classe: string; inscrits: number; actives: number; telephones: number; notifications: number };

export type DossierEtudiant = EtudiantVue & {
  inscriptions: { id: string; annee: string; anneeId: string; classe: string; classeId: string; classeAnneeId?: string; statut: StatutInscription; dateInscription: string }[];
  mandats: { annee: string; classe: string; role: RoleBureau; dateElection: string }[];
  notifications: { id: string; date: string; destinataire: string; message: string; statut: StatutEnvoiSms; objet: string }[];
};

export type AssiduiteEtudiant = {
  etudiant: EtudiantVue;
  lignes: PresenceEtudiantVue[];
  totaux: { seances: number; presents: number; absents: number; justifiees: number; enAttente: number; taux: number };
};

/** Mandat d’un élu, rattaché à l’étudiant (`etudiantId`) ; `inscriptionId`, `classeId` et `anneeId` sont déduits
 * de son inscription de l’année de l’élection. */
export type MandatVue = {
  id: string;
  etudiantId: string;
  inscriptionId: string;
  classeAnneeId?: string;
  classeId: string;
  anneeId: string;
  role: RoleBureau;
  dateElection: string;
  etudiant: { id: string; nom: string; prenom: string; matricule: string };
  enExercice: boolean;
};

export type TableauDeBord = {
  perimetre: { du: string; au: string; classeId: string | null; ueId: string | null };
  seancesEffectuees: number;
  presences: number;
  absences: number;
  absencesNonJustifiees: number;
  justificatifsEnAttente: number;
  taux: number;
  tendance: { semaine: string; taux: number }[];
  parClasse: { id: string; nom: string; taux: number; absencesNonJustifiees: number }[];
  parUE: { id: string; code: string; nom: string; taux: number }[];
  topAbsences: { etudiantId: string; nom: string; classe: string; absencesNonJustifiees: number }[];
};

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

/** État d'un SMS dans la file d'envoi (« simule » ne concerne que les envois d'avant la passerelle réelle). */
export type StatutEnvoiSms = "en_attente" | "envoye" | "echec" | "non_configure" | "bloque" | "simule";

/** Ce que l'API dit d'un SMS qu'elle vient de provoquer : son état, jamais son contenu (code de vérification, mot de passe temporaire). */
export type ReponseSms = { sms?: { destinataire: string | null; statut: StatutEnvoiSms | "sans_telephone"; erreur: string | null } };

/** Ligne de `GET /comptes-etudiants` (pas une `EtudiantVue` : ni inscription ni parents). */
export type CompteEtudiantVue = {
  id: string;
  nom: string;
  prenom: string;
  matricule: string;
  identifiant: string;
  statutCompte: StatutCompte;
  dernierAcces: string | null;
  appareilAssocie: boolean;
  appareilDecrit: string | null;
  activeLe: string | null;
  telephoneRenseigne: boolean;
  /** Année d'inscription terminée sans réinscription : connexion refusée jusqu'à la réinscription. */
  expire: boolean;
};

/** Verdict d'une ligne de la liste des inscriptions importée. */
export type VerdictImport = "creation" | "reinscription" | "deja_inscrit" | "doublon" | "rejet";

export type RapportImport = {
  annee: { id: string; libelle: string };
  /** Comment les dates ont été lues (« JJ/MM/AAAA » ou « MM/JJ/AAAA (Excel réglé à l'américaine) »). */
  formatDates: string;
  /** Ligne d'en-tête trouvée dans le fichier (un titre au-dessus est permis). */
  ligneEntete: number;
  lignes: {
    ligne: number;
    nom: string;
    prenom: string;
    classe: string;
    telephone: string | null;
    verdict: VerdictImport;
    motifs: string[];
    avertissements: string[];
    matricule: string | null;
  }[];
  totaux: Record<VerdictImport, number> & { sansTelephone: number };
};

/** Un compte vu par l'administrateur (tous types confondus). */
export type CompteAdministrationVue = {
  id: string;
  type: "etudiant" | "enseignant" | "personnel" | "administrateur";
  nom: string;
  prenom: string;
  identifiant: string;
  roles: Role[];
  fonction: string | null;
  statutCompte: StatutCompte;
  expire: boolean;
  dernierAcces: string | null;
};

/** Session ouverte d'un compte (jamais le jeton). */
export type SessionAdministrationVue = { id: string; client: "web" | "mobile"; ouverteLe: string; expireLe: string };

/** Une ligne du journal des actions. */
export type EntreeJournalVue = { id: string; date: string; auteur: string; action: string; libelle: string; cible: string | null; details: string | null };

/** Réglages de la plateforme. */
export type ParametreVue = {
  cle: "geofence" | "campus_lat" | "campus_lng" | "campus_rayon" | "campus_precision" | "sms_expediteur";
  libelle: string;
  valeur: string | number | null;
  source: "plateforme" | "serveur";
  modifieLe: string | null;
  modifiePar: string | null;
};
export type ParametresVue = { parametres: ParametreVue[]; lectureSeule: { fuseau: string; fournisseurSms: string | null } };

/** État de la plateforme. */
export type SurveillanceVue = {
  serveur: { demarreLe: string; versionNode: string; memoireMo: number };
  base: { ok: boolean; latenceMs: number | null; tailleMo: number | null };
  sms: {
    fournisseur: string | null;
    enAttente: number;
    sur7Jours: Record<string, number>;
    derniersEchecs: { id: string; date: string; objet: string; statut: string; tentatives: number; erreur: string | null }[];
  };
  traitements: { cle: string; libelle: string; frequence: string; dernierSucces: string | null; derniereErreur: string | null; erreur: string | null }[];
};

/** Année académique vue par l'administrateur, pour l'archivage. */
/** RG45 : une sauvegarde automatique quotidienne conservée (les 14 plus récentes). */
export type SauvegardeAutomatiqueVue = { date: string; faiteLe: string; details: string | null };

export type AnneeArchivageVue = { id: string; libelle: string; dateDebut: string; dateFin: string; terminee: boolean; archiveeLe: string | null; archiveePar: string | null };
