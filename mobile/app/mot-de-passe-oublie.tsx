import { useState } from "react";
import { Image, KeyboardAvoidingView, Platform, View, useWindowDimensions } from "react-native";
import { router } from "expo-router";
import { Button } from "@/components/Button";
import { BackButton } from "@/components/EduIcons";
import { Input } from "@/components/Input";
import { ScreenHeader, goBack } from "@/components/ScreenHeader";
import { Bandeau, Ecran } from "@/components/Ui";
import { api, messageErreur } from "@/lib/api";
import { erreurTelephone } from "@/lib/telephone";

// Ratio réel du PNG (1536×1024).
const ILLUSTRATION_RATIO = 1536 / 1024;

/** CU26 - Réinitialiser son mot de passe oublié, par code à usage unique envoyé par SMS. */
export default function MotDePasseOublieScreen() {
  const { width } = useWindowDimensions();
  const largeurImage = Math.min(width * 0.6, 250);
  const hauteurImage = largeurImage / ILLUSTRATION_RATIO;
  const [etape, setEtape] = useState<"demande" | "code" | "fini">("demande");
  const [identifiant, setIdentifiant] = useState("");
  const [contact, setContact] = useState("");
  // Vérifié avant l'envoi : numéro congolais à 9 chiffres (le serveur applique la même règle).
  const [erreurNumero, setErreurNumero] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [nouveau, setNouveau] = useState("");
  const [info, setInfo] = useState<string | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const [enCours, setEnCours] = useState(false);

  const executer = async (action: () => Promise<void>) => {
    setErreur(null);
    setEnCours(true);
    try {
      await action();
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
          <Image source={require("../assets/images/hero_mot_de_passe_oublie.png")} style={{ width: largeurImage, height: hauteurImage }} resizeMode="contain" />
        </View>
        <View style={{ marginBottom: 18 }}>
          <ScreenHeader title="Mot de passe oublié" subtitle="Un code vous sera envoyé par SMS." />
        </View>
        {erreur && <Bandeau texte={erreur} />}
        {etape === "demande" && (
          <>
            <Input label="Identifiant (matricule)" icon="person-outline" autoCapitalize="characters" value={identifiant} onChangeText={setIdentifiant} />
            <Input
                label="Numéro de téléphone du compte"
                icon="call-outline"
                keyboardType="phone-pad"
                placeholder="06 123 45 67"
                value={contact}
                onChangeText={(v) => {
                  setContact(v);
                  setErreurNumero(null);
                }}
                onBlur={() => contact.trim() && setErreurNumero(erreurTelephone(contact))}
                error={erreurNumero ?? undefined}
              />
            <Button
              label="Recevoir un code"
              icon="send-outline"
              loading={enCours}
              disabled={!identifiant || !contact}
              onPress={() =>
                executer(async () => {
                    const invalide = erreurTelephone(contact);
                    if (invalide) return setErreurNumero(invalide);
                  const r = await api<{ message: string }>("auth/mot-de-passe-oublie", { methode: "POST", corps: { identifiant: identifiant.trim(), contact } });
                  setInfo(r.message);
                  setEtape("code");
                })
              }
            />
          </>
        )}
        {etape === "code" && (
          <>
            {info && <Bandeau texte={info} ton="primary" />}
            <Input label="Code reçu" icon="keypad-outline" keyboardType="number-pad" maxLength={6} value={code} onChangeText={setCode} />
            <Input label="Nouveau mot de passe" icon="lock-closed-outline" secureTextEntry value={nouveau} onChangeText={setNouveau} />
            <Button
              label="Enregistrer"
              loading={enCours}
              disabled={code.length !== 6 || !nouveau}
              onPress={() =>
                executer(async () => {
                  await api("auth/mot-de-passe-oublie/confirmation", { methode: "POST", corps: { identifiant: identifiant.trim(), code, nouveau } });
                  setEtape("fini");
                })
              }
            />
          </>
        )}
        {etape === "fini" && (
          <>
            <Bandeau texte="Mot de passe réinitialisé. Vous pouvez vous connecter." ton="success" />
            <Button label="Aller à la connexion" onPress={() => router.replace("/connexion")} />
          </>
        )}
      </Ecran>
    </KeyboardAvoidingView>
  );
}
