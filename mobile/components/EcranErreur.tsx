import { useEffect } from "react";
import { StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { router, type ErrorBoundaryProps } from "expo-router";
import { Button } from "@/components/Button";
import { signalerErreur } from "@/lib/crashlytics";
import { colors } from "@/theme/colors";
import { fontFamily, fontSize } from "@/theme/typography";

/**
 * Écran de secours d'Expo Router (exporté comme `ErrorBoundary` par app/_layout.tsx) : un écran qui plante au
 * rendu n'emporte plus toute l'application. L'erreur part dans Crashlytics comme rapport « non fatal ».
 */
export function EcranErreur({ error, retry }: ErrorBoundaryProps) {
  useEffect(() => {
    signalerErreur(error, "Écran planté (ErrorBoundary)");
  }, [error]);

  return (
    <View style={styles.page}>
      <View style={styles.icone}>
        <Ionicons name="alert-circle-outline" size={34} color={colors.danger} />
      </View>
      <Text style={styles.titre}>Cet écran a rencontré un problème</Text>
      <Text style={styles.texte}>L'incident a été signalé à l'équipe technique. Vous pouvez réessayer ou revenir à l'accueil.</Text>
      <Button label="Réessayer" icon="refresh" onPress={() => void retry()} style={styles.bouton} />
      <Button label="Revenir à l'accueil" variant="outline" onPress={() => router.replace("/")} style={styles.bouton} />
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, alignItems: "center", justifyContent: "center", padding: 28, backgroundColor: colors.paper },
  icone: { width: 64, height: 64, borderRadius: 32, alignItems: "center", justifyContent: "center", backgroundColor: colors.dangerSoft, marginBottom: 18 },
  titre: { fontFamily: fontFamily.bodyBold, fontSize: fontSize.lg, color: colors.ink, textAlign: "center" },
  texte: { marginTop: 8, marginBottom: 22, fontFamily: fontFamily.body, fontSize: fontSize.sm, lineHeight: 20, color: colors.inkSecondary, textAlign: "center" },
  bouton: { alignSelf: "stretch", marginTop: 10 },
});
