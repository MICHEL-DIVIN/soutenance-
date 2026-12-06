import { Platform } from "react-native";
import Constants, { ExecutionEnvironment } from "expo-constants";
import * as Device from "expo-device";
import type { NotificationResponse } from "expo-notifications";
import { api } from "./api";
import { colors } from "@/theme/colors";

/**
 * Notifications push (Expo Push), sur le modèle de BI-LINKS.
 *
 * Expo Go ne reçoit plus de notifications distantes depuis le SDK 53, et `expo-notifications` y avertit dès son
 * import : le module est donc chargé à la demande, et jamais dans Expo Go ni sur le web. Il faut un build de
 * développement (`eas build --profile development`) ou un APK pour les recevoir ; ailleurs, l'application
 * fonctionne normalement, sans push.
 */
type ModuleNotifications = typeof import("expo-notifications");

const disponible = Platform.OS !== "web" && Constants.executionEnvironment !== ExecutionEnvironment.StoreClient;

let charge: ModuleNotifications | null | undefined;

function notifications(): ModuleNotifications | null {
  if (!disponible) return null;
  if (charge !== undefined) return charge;
  try {
    const m = require("expo-notifications") as ModuleNotifications;
    // Application ouverte : la notification s'affiche quand même (bannière + liste), l'utilisateur peut la toucher.
    m.setNotificationHandler({
      handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }),
    });
    charge = m;
  } catch {
    charge = null; // module natif absent (simulateur sans services, build sans le plugin)
  }
  return charge;
}

/** Identifiant du projet EAS : exigé par Expo pour délivrer un jeton (`app.json` → `extra.eas.projectId`). */
function idProjet(): string | undefined {
  const depuisConfig = (Constants.expoConfig?.extra as { eas?: { projectId?: string } } | undefined)?.eas?.projectId ?? Constants.easConfig?.projectId;
  return depuisConfig?.trim() || process.env.EXPO_PUBLIC_EAS_PROJECT_ID?.trim() || undefined;
}

let dernierJeton: string | null = null;

/**
 * Demande l'autorisation (une seule fois), crée le canal Android et enregistre le téléphone auprès du serveur
 * pour la session courante. Renvoie le jeton, ou `null` si les notifications sont indisponibles ou refusées -
 * jamais d'erreur : l'application doit fonctionner sans.
 */
export async function enregistrerPush(): Promise<string | null> {
  const N = notifications();
  const projectId = idProjet();
  if (!N || !Device.isDevice || !projectId) return null;
  try {
    let { status } = await N.getPermissionsAsync();
    if (status !== "granted") status = (await N.requestPermissionsAsync()).status;
    if (status !== "granted") return null;
    if (Platform.OS === "android") {
      await N.setNotificationChannelAsync("default", {
        name: "eduKa",
        importance: N.AndroidImportance.HIGH,
        vibrationPattern: [0, 250, 250, 250],
        lightColor: colors.primary,
      });
    }
    const { data: jeton } = await N.getExpoPushTokenAsync({ projectId });
    await api("notifications/push-token", { methode: "POST", corps: { jeton, plateforme: Platform.OS === "ios" ? "ios" : "android" } });
    dernierJeton = jeton;
    return jeton;
  } catch {
    return null; // hors ligne, autorisation refusée par le système, projet EAS mal configuré
  }
}

/** Retire le téléphone avant une déconnexion volontaire. Le serveur le fait aussi quand la session se ferme. */
export async function retirerPush(): Promise<void> {
  if (!dernierJeton) return;
  const jeton = dernierJeton;
  dernierJeton = null;
  await api(`notifications/push-token/${encodeURIComponent(jeton)}`, { methode: "DELETE" }).catch(() => undefined);
}

/**
 * Appelle `surToucher` avec le lien de la notification touchée - application en arrière-plan, ou fermée
 * (la notification qui l'a ouverte est rejouée au démarrage). Renvoie la fonction de désabonnement.
 */
export function ecouterNotificationsTouchees(surToucher: (lien: string | undefined) => void): () => void {
  const N = notifications();
  if (!N) return () => undefined;
  const lienDe = (r: NotificationResponse | null) => (r?.notification.request.content.data as { lien?: string } | undefined)?.lien;
  let actif = true;
  N.getLastNotificationResponseAsync()
    .then((r) => {
      if (actif && r) surToucher(lienDe(r));
    })
    .catch(() => undefined);
  const abonnement = N.addNotificationResponseReceivedListener((r) => surToucher(lienDe(r)));
  return () => {
    actif = false;
    abonnement.remove();
  };
}
