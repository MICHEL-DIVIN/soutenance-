import { ScrollView, StyleSheet } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Stack } from "expo-router";
import { EtatErreur } from "@/components/EtatErreur";
import { colors } from "@/theme/colors";

/** Lien ou notification pointant vers un écran qui n'existe pas (ou plus) : page 404 au lieu d'un écran vide. */
export default function PageIntrouvable() {
  return (
    <SafeAreaView style={styles.page}>
      <Stack.Screen options={{ headerShown: false }} />
      <ScrollView contentContainerStyle={styles.contenu}>
        <EtatErreur nature="introuvable" titre="Cette page n'existe pas" />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.paper },
  contenu: { flexGrow: 1, justifyContent: "center", padding: 20 },
});
