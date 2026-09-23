"use client";

import { chiffrer, dechiffrer } from "./chiffrementLocal";

/** Cache local du secret de séance (CU18 hors ligne) côté web — équivalent de `mobile/lib/qrCache.ts`, sur
 * `localStorage` plutôt qu'AsyncStorage, chiffré (voir `chiffrementLocal.ts` et sa limite assumée côté web).
 * Permet au poste/tablette enseignant de continuer à générer le QR localement si le réseau tombe, tant que le
 * secret a été reçu au moins une fois en ligne. */

const cle = (seanceId: string) => `ciras:secret-seance:${seanceId}`;

export async function memoriserSecretSeance(seanceId: string, secretSeance: string): Promise<void> {
  try {
    window.localStorage.setItem(cle(seanceId), await chiffrer(secretSeance));
  } catch {
    // Pas grave : le secret sera re-mémorisé à la prochaine lecture réussie du QR en ligne.
  }
}

export async function lireSecretSeance(seanceId: string): Promise<string | null> {
  try {
    const brut = window.localStorage.getItem(cle(seanceId));
    return brut ? await dechiffrer(brut) : null;
  } catch {
    return null;
  }
}

export function oublierSecretSeance(seanceId: string): void {
  try {
    window.localStorage.removeItem(cle(seanceId));
  } catch {
    // Un secret périmé qui reste en cache n'est pas un problème de sécurité (il expire avec la fenêtre de la
    // séance côté serveur), seulement un oubli de nettoyage sans conséquence.
  }
}
