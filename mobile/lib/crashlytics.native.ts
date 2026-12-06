import Constants, { ExecutionEnvironment } from "expo-constants";
import type { ProfilSession } from "./types";

/**
 * Remontée des plantages vers Firebase Crashlytics (Android, iOS). Les plantages natifs et les exceptions
 * JavaScript non rattrapées sont envoyés automatiquement (voir firebase.json) ; ce module ajoute le contexte.
 *
 * Données personnelles : seuls l'identifiant interne du compte et son rôle sont transmis - jamais le nom, le
 * matricule, le téléphone ni le contenu des écrans. La collecte est désactivée en développement
 * (`crashlytics_debug_enabled: false`) : seules les versions installées (APK, Play Store) envoient des rapports.
 * Le fichier `crashlytics.ts` (sans `.native`) est la version web, qui ne fait rien.
 *
 * Expo Go ne contient pas le module natif Firebase : l'importer y ferait planter l'application au démarrage.
 * Le module n'est donc chargé (require) que dans une version compilée ; dans Expo Go, tout est sans effet.
 */
const fb: typeof import("@react-native-firebase/crashlytics") | null =
  Constants.executionEnvironment !== ExecutionEnvironment.StoreClient
    ? require("@react-native-firebase/crashlytics")
    : null;
const instance = () => fb!.getCrashlytics();

/** Rattache les prochains rapports au compte connecté, ou les détache à la déconnexion (`null`). */
export function identifierUtilisateur(profil: Pick<ProfilSession, "id" | "role" | "estDelegue"> | null): void {
  if (!fb) return;
  const { setAttribute, setUserId } = fb;
  const c = instance();
  void setUserId(c, profil?.id ?? "").catch(() => {});
  void setAttribute(c, "role", profil?.role ?? "deconnecte").catch(() => {});
  void setAttribute(c, "delegue", profil?.estDelegue ? "oui" : "non").catch(() => {});
}

/** Fil d'Ariane joint au prochain rapport (écran ouvert, action lancée) - sans donnée personnelle. */
export function journal(message: string): void {
  if (!fb) return;
  fb.log(instance(), message);
}

/** Erreur rattrapée mais anormale (écran qui plante, état incohérent) : rapport « non fatal ». */
export function signalerErreur(erreur: unknown, contexte?: string): void {
  // Expo Go : pas de Crashlytics, mais l'erreur reste visible dans la console (comme la version web).
  if (!fb) return console.error(contexte ?? "Erreur", erreur);
  const { log, recordError } = fb;
  const e = erreur instanceof Error ? erreur : new Error(typeof erreur === "string" ? erreur : "Erreur inconnue");
  if (contexte) log(instance(), contexte);
  recordError(instance(), e);
}

/** Plantage volontaire pour vérifier la chaîne de bout en bout (version installée, sans débogueur attaché). */
export function plantageDeTest(): void {
  if (!fb) return;
  fb.log(instance(), "Plantage de test déclenché depuis l'écran Profil");
  fb.crash(instance());
}

export const crashlyticsDisponible = fb !== null;
