import type { ProfilSession } from "./types";

/**
 * Version web (application servie par Expo dans un navigateur) : Firebase Crashlytics n'existe qu'en natif.
 * Mêmes fonctions que `crashlytics.native.ts`, sans effet ; Metro choisit le bon fichier selon la plateforme.
 */
export function identifierUtilisateur(_profil: Pick<ProfilSession, "id" | "role" | "estDelegue"> | null): void {}

export function journal(_message: string): void {}

export function signalerErreur(erreur: unknown, contexte?: string): void {
  console.error(contexte ?? "Erreur", erreur);
}

export function plantageDeTest(): void {}

export const crashlyticsDisponible = false;
