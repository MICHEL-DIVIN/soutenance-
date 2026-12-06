import { useEffect } from "react";
import { Stack, router, usePathname } from "expo-router";
import { StatusBar } from "expo-status-bar";
import * as SplashScreen from "expo-splash-screen";
import { colors } from "@/theme/colors";
import {
  useFonts,
  Inter_400Regular,
  Inter_500Medium,
  Inter_600SemiBold,
  Inter_700Bold,
  Inter_800ExtraBold,
} from "@expo-google-fonts/inter";
import { demarrerSynchronisation } from "@/lib/synchronisation";
import { enregistrerPush, ecouterNotificationsTouchees } from "@/lib/push";
import { ecranMobile } from "@/lib/liens";
import { useSession } from "@/lib/session";
import { IntroAnimee } from "@/components/Animations";
import { EcranErreur } from "@/components/EcranErreur";
import { identifierUtilisateur, journal } from "@/lib/crashlytics";

/** Un écran qui plante au rendu affiche un écran de secours et part dans Crashlytics (rapport non fatal). */
export { EcranErreur as ErrorBoundary };

SplashScreen.preventAutoHideAsync().catch(() => {});

// CU17 hors ligne : câblé une seule fois, quel que soit le profil (étudiant comme enseignant) - vide la file
// de scans mis en attente dès que le réseau revient.
demarrerSynchronisation();

/**
 * Notifications push : le téléphone est enregistré dès qu'une session est ouverte (connexion, activation, ou
 * session restaurée au démarrage) ; toucher une notification ouvre l'écran correspondant.
 */
function NotificationsPush() {
  const { token, profil } = useSession();
  const pret = Boolean(token && profil && !profil.motDePasseAChanger);

  useEffect(() => {
    if (pret) void enregistrerPush();
  }, [pret, token]);

  useEffect(() => {
    if (!pret) return;
    return ecouterNotificationsTouchees((lien) => {
      const ecran = ecranMobile(lien);
      if (ecran) setTimeout(() => router.push(ecran), 0); // laisse la navigation se monter au démarrage à froid
    });
  }, [pret]);

  return null;
}

/**
 * Contexte des rapports Crashlytics : le compte connecté (identifiant interne et rôle seulement) et l'écran
 * ouvert, ajouté au fil d'Ariane pour savoir où l'application a planté.
 */
function SuiviPlantages() {
  const { profil, hydrate } = useSession();
  const pathname = usePathname();

  useEffect(() => {
    if (hydrate) identifierUtilisateur(profil);
  }, [hydrate, profil]);

  useEffect(() => {
    journal(`écran ${pathname}`);
  }, [pathname]);

  return null;
}

export default function RootLayout() {
  const [fontsLoaded] = useFonts({
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
    Inter_700Bold,
    Inter_800ExtraBold,
  });

  if (!fontsLoaded) return null;

  // L'écran de démarrage natif est masqué par l'intro elle-même, à sa première mise en page : elle reprend le
  // même logo à la même place, le passage est invisible.
  return (
    <>
      <StatusBar style="dark" />
      <NotificationsPush />
      <SuiviPlantages />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.paper } }} />
      <IntroAnimee pret={() => SplashScreen.hideAsync().catch(() => {})} />
    </>
  );
}
