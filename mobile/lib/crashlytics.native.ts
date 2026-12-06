import Constants from "expo-constants";
import type * as CrashlyticsModule from "@react-native-firebase/crashlytics";
import type { ProfilSession } from "./types";

/**
 * Remontée des plantages vers Firebase Crashlytics (Android, iOS). Les plantages natifs et les exceptions
 * JavaScript non rattrapées sont envoyés automatiquement (voir firebase.json) ; ce module ajoute le contexte.
 *
 * Données personnelles : seuls l'identifiant interne du compte et son rôle sont transmis - jamais le nom, le
 * matricule, le téléphone ni le contenu des écrans. La collecte est désactivée en développement
 * (`crashlytics_debug_enabled: false`) : seules les versions installées (APK, Play Store) envoient des rapports.
 * Le fichier `crashlytics.ts` (sans `.native`) est la version web, qui ne fait rien.
 */

// Expo Go n'embarque pas les modules natifs Firebase : les importer y planterait l'application dès le
// chargement (« Native module NativeRNFBTurboApp is not registered »). On ne les charge donc que dans une
// version installée (APK, build de développement), et partout ailleurs les fonctions ne font rien.
let fb: typeof CrashlyticsModule | null = null;
if (Constants.appOwnership !== "expo") {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    fb = require("@react-native-firebase/crashlytics");
  } catch {
    fb = null;
  }
}

/** Rattache les prochains rapports au compte connecté, ou les détache à la déconnexion (`null`). */
export function identifierUtilisateur(profil: Pick<ProfilSession, "id" | "role" | "estDelegue"> | null): void {
  if (!fb) return;
  const c = fb.getCrashlytics();
  void fb.setUserId(c, profil?.id ?? "").catch(() => {});
  void fb.setAttribute(c, "role", profil?.role ?? "deconnecte").catch(() => {});
  void fb.setAttribute(c, "delegue", profil?.estDelegue ? "oui" : "non").catch(() => {});
}

/** Fil d'Ariane joint au prochain rapport (écran ouvert, action lancée) - sans donnée personnelle. */
export function journal(message: string): void {
  if (fb) fb.log(fb.getCrashlytics(), message);
}

/** Erreur rattrapée mais anormale (écran qui plante, état incohérent) : rapport « non fatal ». */
export function signalerErreur(erreur: unknown, contexte?: string): void {
  const e = erreur instanceof Error ? erreur : new Error(typeof erreur === "string" ? erreur : "Erreur inconnue");
  if (!fb) {
    console.error(contexte ?? "Erreur", e);
    return;
  }
  const c = fb.getCrashlytics();
  if (contexte) fb.log(c, contexte);
  fb.recordError(c, e);
}

/** Plantage volontaire pour vérifier la chaîne de bout en bout (version installée, sans débogueur attaché). */
export function plantageDeTest(): void {
  if (!fb) return;
  const c = fb.getCrashlytics();
  fb.log(c, "Plantage de test déclenché depuis l'écran Profil");
  fb.crash(c);
}

export const crashlyticsDisponible = fb !== null;
