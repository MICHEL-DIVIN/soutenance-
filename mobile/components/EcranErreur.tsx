import { useEffect } from "react";
import { ScrollView, StyleSheet } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import type { ErrorBoundaryProps } from "expo-router";
import { EtatErreur } from "@/components/EtatErreur";
import { signalerErreur } from "@/lib/crashlytics";
import { colors } from "@/theme/colors";

/**
 * Écran de secours d'Expo Router (exporté comme `ErrorBoundary` par app/_layout.tsx) : un écran qui plante au
 * rendu n'emporte plus toute l'application. L'erreur part dans Crashlytics comme rapport « non fatal », et
 * l'utilisateur voit l'état d'erreur complet (explication, conseils, réessayer, rapport à partager).
 */
export function EcranErreur({ error, retry }: ErrorBoundaryProps) {
  useEffect(() => {
    signalerErreur(error, "Écran planté (ErrorBoundary)");
  }, [error]);

  return (
    <SafeAreaView style={styles.page}>
      <ScrollView contentContainerStyle={styles.contenu}>
        <EtatErreur nature="inattendue" onReessayer={() => retry()} detail={error?.message} />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.paper },
  contenu: { flexGrow: 1, justifyContent: "center", padding: 20 },
});
