import { crash, getCrashlytics, log, recordError, setAttribute, setUserId } from "@react-native-firebase/crashlytics";
import type { ProfilSession } from "./types";

/**
 * Remontée des plantages vers Firebase Crashlytics (Android, iOS). Les plantages natifs et les exceptions
 * JavaScript non rattrapées sont envoyés automatiquement (voir firebase.json) ; ce module ajoute le contexte.
 *
 * Données personnelles : seuls l'identifiant interne du compte et son rôle sont transmis — jamais le nom, le
 * matricule, le téléphone ni le contenu des écrans. La collecte est désactivée en développement
 * (`crashlytics_debug_enabled: false`) : seules les versions installées (APK, Play Store) envoient des rapports.
 * Le fichier `crashlytics.ts` (sans `.native`) est la version web, qui ne fait rien.
 */
const instance = () => getCrashlytics();

/** Rattache les prochains rapports au compte connecté, ou les détache à la déconnexion (`null`). */
export function identifierUtilisateur(profil: Pick<ProfilSession, "id" | "role" | "estDelegue"> | null): void {
  const c = instance();
  void setUserId(c, profil?.id ?? "").catch(() => {});
  void setAttribute(c, "role", profil?.role ?? "deconnecte").catch(() => {});
  void setAttribute(c, "delegue", profil?.estDelegue ? "oui" : "non").catch(() => {});
}

/** Fil d'Ariane joint au prochain rapport (écran ouvert, action lancée) — sans donnée personnelle. */
export function journal(message: string): void {
  log(instance(), message);
}

/** Erreur rattrapée mais anormale (écran qui plante, état incohérent) : rapport « non fatal ». */
export function signalerErreur(erreur: unknown, contexte?: string): void {
  const e = erreur instanceof Error ? erreur : new Error(typeof erreur === "string" ? erreur : "Erreur inconnue");
  if (contexte) log(instance(), contexte);
  recordError(instance(), e);
}

/** Plantage volontaire pour vérifier la chaîne de bout en bout (version installée, sans débogueur attaché). */
export function plantageDeTest(): void {
  log(instance(), "Plantage de test déclenché depuis l'écran Profil");
  crash(instance());
}

export const crashlyticsDisponible = true;
