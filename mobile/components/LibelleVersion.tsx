import { Alert, Pressable, Text, type TextStyle } from "react-native";
import { crashlyticsDisponible, plantageDeTest } from "@/lib/crashlytics";

/**
 * Libellé de bas de page du profil. Un appui long (3 s) propose un plantage de test, pour vérifier que les
 * rapports arrivent bien dans la console Firebase Crashlytics (version installée seulement, sans débogueur).
 */
export function LibelleVersion({ libelle, style }: { libelle: string; style: TextStyle }) {
  const proposerPlantage = () => {
    if (!crashlyticsDisponible) return;
    Alert.alert(
      "Plantage de test",
      "L'application va se fermer et envoyer un rapport de test à Crashlytics. Rouvrez-la ensuite pour que le rapport parte.",
      [
        { text: "Annuler", style: "cancel" },
        { text: "Planter l'application", style: "destructive", onPress: plantageDeTest },
      ],
    );
  };

  return (
    <Pressable onLongPress={proposerPlantage} delayLongPress={3000} accessible={false}>
      <Text style={style}>{libelle}</Text>
    </Pressable>
  );
}
