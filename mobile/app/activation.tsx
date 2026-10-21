import { useState } from "react";
import { Image, KeyboardAvoidingView, Platform, View, useWindowDimensions } from "react-native";
import { router } from "expo-router";
import { Button } from "@/components/Button";
import { BackButton } from "@/components/EduIcons";
import { Input } from "@/components/Input";
import { ScreenHeader, goBack } from "@/components/ScreenHeader";
import { Bandeau, Ecran } from "@/components/Ui";
import { api, messageErreur } from "@/lib/api";
import { descriptionAppareil, identifiantAppareil, ouvrirSession } from "@/lib/session";
import type { ProfilSession } from "@/lib/types";

// Ratio réel du PNG (1448×1086).
const ILLUSTRATION_RATIO = 1448 / 1086;

/**
 * CU24 — Activer son compte : le matricule suffit (l'étudiant a pu être inscrit sans téléphone). Il choisit son
 * mot de passe ; ce téléphone devient son appareil de pointage, et sa description est gardée par le serveur.
 */
export default function ActivationScreen() {
  const [matricule, setMatricule] = useState("");
  const [motDePasse, setMotDePasse] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [erreur, setErreur] = useState<string | null>(null);
  const [enCours, setEnCours] = useState(false);
  const { width } = useWindowDimensions();
  const largeurImage = Math.min(width * 0.56, 230);
  const hauteurImage = largeurImage / ILLUSTRATION_RATIO;

  const activer = async () => {
    setErreur(null);
    if (motDePasse !== confirmation) {
      setErreur("La confirmation ne correspond pas au mot de passe.");
      return;
    }
    setEnCours(true);
    try {
      const r = await api<{ token: string; profil: ProfilSession }>("auth/activation", {
        methode: "POST",
        corps: { matricule: matricule.trim(), motDePasse, identifiantAppareil: await identifiantAppareil(), appareilDecrit: descriptionAppareil() },
      });
      ouvrirSession(r.token, r.profil);
      router.replace("/");
    } catch (e) {
      setErreur(messageErreur(e));
    } finally {
      setEnCours(false);
    }
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <Ecran bas={40}>
        <BackButton onPress={goBack} />
        <View style={{ alignItems: "center", height: hauteurImage, marginTop: -8, marginBottom: 4 }}>
          <Image source={require("../assets/images/hero_compte_active.png")} style={{ width: largeurImage, height: hauteurImage }} resizeMode="contain" />
        </View>
        <View style={{ marginBottom: 18 }}>
          <ScreenHeader title="Activer mon compte" subtitle="Ce téléphone deviendra votre appareil de pointage." />
        </View>
        {erreur && <Bandeau texte={erreur} />}
        <Input label="Matricule reçu à l'inscription" icon="id-card-outline" autoCapitalize="characters" autoCorrect={false} value={matricule} onChangeText={setMatricule} />
        <Input label="Choisissez un mot de passe (8 caractères, lettres et chiffres)" icon="lock-closed-outline" secureTextEntry value={motDePasse} onChangeText={setMotDePasse} />
        <Input label="Confirmez le mot de passe" icon="lock-closed-outline" secureTextEntry value={confirmation} onChangeText={setConfirmation} />
        <Button label="Activer" icon="checkmark-circle-outline" loading={enCours} disabled={!matricule || !motDePasse} onPress={activer} />
      </Ecran>
    </KeyboardAvoidingView>
  );
}
