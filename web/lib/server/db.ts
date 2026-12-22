import fs from "node:fs";
import type {
  AnneeAcademique,
  BureauDeClasse,
  Chapitre,
  Classe,
  Departement,
  EmploiDuTemps,
  FicheDeCours,
  Inscription,
  Parent,
  Presence,
  Salle,
  Seance,
  Semestre,
  UE,
  Utilisateur,
} from "@/lib/domain";
import { construireJeuDeDemonstration } from "./seed";
import { DOSSIER_DONNEES, FICHIER_BASE } from "./chemins";

export type UtilisateurStocke = Utilisateur & { motDePasseHash: string | null };

export type SessionStockee = {
  token: string;
  utilisateurId: string;
  client: "web" | "mobile";
  creeLe: string;
};

export type CodeVerification = {
  id: string;
  objet: "reinitialisation" | "telephone";
  utilisateurId: string;
  code: string;
  nouveauContact: string | null;
  expireA: string;
  utilise: boolean;
  tentatives: number;
};

/**
 * État d'un SMS dans la file d'envoi du Service de notification.
 * « simule » ne concerne que les envois d'avant la passerelle réelle.
 */
export type StatutEnvoi = "en_attente" | "envoye" | "echec" | "non_configure" | "bloque" | "simule";

/** Journal et file d'envoi du Service de notification (IEnvoi) : chaque SMS est enregistré, puis transmis à la passerelle. */
export type EnvoiSms = {
  id: string;
  date: string;
  destinataire: string;
  message: string;
  objet: "absence" | "regularisation" | "mot_de_passe_temporaire" | "code_verification" | "compte" | "changement_telephone";
  etudiantId: string | null;
  statut: StatutEnvoi;
  tentatives: number;
  /** Prochaine tentative possible (ISO), tant que le statut est « en_attente ». */
  prochaineTentative: string | null;
  envoyeLe: string | null;
  /** Identifiant attribué par le fournisseur, pour retrouver le message dans son tableau de bord. */
  idExterne: string | null;
  erreur: string | null;
};

export type Base = {
  version: number;
  utilisateurs: UtilisateurStocke[];
  parents: Parent[];
  departements: Departement[];
  classes: Classe[];
  ues: UE[];
  chapitres: Chapitre[];
  annees: AnneeAcademique[];
  semestres: Semestre[];
  inscriptions: Inscription[];
  emploisDuTemps: EmploiDuTemps[];
  seances: Seance[];
  salles: Salle[];
  presences: Presence[];
  fiches: FicheDeCours[];
  bureaux: BureauDeClasse[];
  sessions: SessionStockee[];
  codes: CodeVerification[];
  envois: EnvoiSms[];
};

export const VERSION_SCHEMA = 1;

type Cache = { base: Base; mtime: number };
type ApresEcriture = (base: Base) => void;
const globalCiras = globalThis as unknown as { __cirasBase?: Cache; __cirasApresEcriture?: ApresEcriture };

/** Rappel exécuté après chaque écriture validée (le Service de notification y déclenche l'envoi des SMS en attente). */
export function definirApresEcriture(rappel: ApresEcriture) {
  globalCiras.__cirasApresEcriture = rappel;
}

function signalerEcriture(base: Base) {
  try {
    globalCiras.__cirasApresEcriture?.(base);
  } catch (erreur) {
    console.error("[apres-ecriture]", erreur);
  }
}

function mtimeFichier(): number {
  try {
    return fs.statSync(FICHIER_BASE).mtimeMs;
  } catch {
    return -1;
  }
}

function persister(base: Base) {
  fs.mkdirSync(DOSSIER_DONNEES, { recursive: true });
  const tmp = `${FICHIER_BASE}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(base, null, 2), "utf8");
  fs.renameSync(tmp, FICHIER_BASE);
  globalCiras.__cirasBase = { base, mtime: mtimeFichier() };
}

function charger(): Base {
  const mtime = mtimeFichier();
  const cache = globalCiras.__cirasBase;
  if (cache && cache.mtime === mtime) return cache.base;

  if (mtime >= 0) {
    const base = JSON.parse(fs.readFileSync(FICHIER_BASE, "utf8")) as Base;
    if (base.version === VERSION_SCHEMA) {
      // Envois antérieurs à la passerelle réelle : ils n'ont pas d'état et ne doivent jamais repartir.
      for (const envoi of base.envois) envoi.statut ??= "simule";
      // Présences antérieures à la case « sans téléphone » (CU11).
      for (const presence of base.presences) presence.sansTelephone ??= false;
      globalCiras.__cirasBase = { base, mtime };
      return base;
    }
  }
  const base = construireJeuDeDemonstration();
  persister(base);
  return base;
}

/** Lecture seule. Les traitements sont synchrones : aucune écriture concurrente ne peut s'intercaler. */
export function lire<T>(lecteur: (base: Base) => T): T {
  return lecteur(charger());
}

/**
 * Toute écriture passe par ici, en transaction : la mutation porte sur une copie,
 * validée (persistée) seulement si elle aboutit sans exception.
 */
export function ecrire<T>(mutation: (base: Base) => T): T {
  const copie = structuredClone(charger());
  const resultat = mutation(copie);
  persister(copie);
  signalerEcriture(copie);
  return resultat;
}

/** Écriture conditionnelle : ne persiste que si la mutation signale un changement. */
export function ecrireSiModifie(mutation: (base: Base) => boolean): boolean {
  const copie = structuredClone(charger());
  const modifie = mutation(copie);
  if (modifie) {
    persister(copie);
    signalerEcriture(copie);
  }
  return modifie;
}

export function reinitialiser(): void {
  persister(construireJeuDeDemonstration());
}
