import { useEffect, useState } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";

/**
 * File d'attente locale des scans tentés hors ligne (CU17 hors ligne) — persistée le temps que le réseau
 * revienne, puis vidée par `synchronisation.ts` via `POST pointage/scan-differe`. Même pattern qu'`AsyncStorage`
 * déjà utilisé pour la session (`lib/session.ts`) : un seul blob JSON, pas de base locale (`expo-sqlite`) —
 * le volume attendu est minime (quelques scans en attente au plus, jamais des centaines).
 */

const CLE_FILE = "ciras:file-pointage";
const TAILLE_AVERTISSEMENT = 50; // au-delà, l'UI doit prévenir plutôt que de purger silencieusement

export type ScanEnAttente = {
  idLocal: string;
  contenu: string;
  lat?: number;
  lng?: number;
  precision?: number;
  identifiantAppareil: string;
  horodatageScan: string; // ISO 8601, capturé au moment du scan réel — jamais celui de l'envoi
  tentativesEchouees: number;
  derniereErreur?: string;
};

let file: ScanEnAttente[] = [];
let hydrate = false;
let abonnes: ((f: ScanEnAttente[]) => void)[] = [];

function emettre() {
  abonnes.forEach((a) => a(file));
}

async function persister() {
  try {
    await AsyncStorage.setItem(CLE_FILE, JSON.stringify(file));
  } catch {
    // Une écriture qui échoue ne doit jamais bloquer le scan en cours — l'entrée reste en mémoire pour
    // cette session, et sera re-persistée au prochain ajout.
  }
}

const hydratation = AsyncStorage.getItem(CLE_FILE)
  .then((brut) => {
    file = brut ? (JSON.parse(brut) as ScanEnAttente[]) : [];
  })
  .catch(() => {
    file = [];
  })
  .finally(() => {
    hydrate = true;
    emettre();
  });

/** Attend l'hydratation depuis AsyncStorage avant de lire/modifier la file — évite d'écraser une file
 * persistée par une file vide si un appel arrive avant la fin du chargement initial. */
export async function pretePourUtilisation(): Promise<void> {
  await hydratation;
}

export function scansEnAttente(): ScanEnAttente[] {
  return file;
}

export function fileProcheDeLaLimite(): boolean {
  return file.length >= TAILLE_AVERTISSEMENT;
}

export async function ajouterScanEnAttente(scan: Omit<ScanEnAttente, "tentativesEchouees">): Promise<void> {
  await pretePourUtilisation();
  file = [...file, { ...scan, tentativesEchouees: 0 }];
  emettre();
  await persister();
}

export async function retirerScansEnAttente(idsLocaux: string[]): Promise<void> {
  await pretePourUtilisation();
  const aRetirer = new Set(idsLocaux);
  file = file.filter((s) => !aRetirer.has(s.idLocal));
  emettre();
  await persister();
}

export async function marquerEchecs(echecs: { idLocal: string; erreur: string }[]): Promise<void> {
  await pretePourUtilisation();
  const erreurParId = new Map(echecs.map((e) => [e.idLocal, e.erreur]));
  file = file.map((s) => (erreurParId.has(s.idLocal) ? { ...s, tentativesEchouees: s.tentativesEchouees + 1, derniereErreur: erreurParId.get(s.idLocal) } : s));
  emettre();
  await persister();
}

/** Identifiant purement local (corrélation avec la réponse du serveur, voir `synchronisation.ts`) — jamais
 * envoyé comme identifiant métier, pas besoin d'être cryptographiquement fort. */
export function genererIdLocal(): string {
  return `loc-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export function useFilePointage() {
  const [courante, setCourante] = useState(file);
  useEffect(() => {
    abonnes.push(setCourante);
    setCourante(file);
    return () => {
      abonnes = abonnes.filter((a) => a !== setCourante);
    };
  }, []);
  return courante;
}
