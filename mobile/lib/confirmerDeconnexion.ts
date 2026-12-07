import { Alert, Platform } from "react-native";

/** Demande confirmation avant de fermer la session (`Alert` est sans effet sur le web : repli sur `confirm`). */
export function confirmerDeconnexion(deconnecter: () => void): void {
  const titre = "Se déconnecter ?";
  const message = "Vous devrez saisir à nouveau votre identifiant et votre mot de passe.";
  if (Platform.OS === "web") {
    if (window.confirm(`${titre}
${message}`)) deconnecter();
    return;
  }
  Alert.alert(titre, message, [
    { text: "Annuler", style: "cancel" },
    { text: "Se déconnecter", style: "destructive", onPress: deconnecter },
  ]);
}
