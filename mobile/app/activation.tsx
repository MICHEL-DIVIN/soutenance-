import { useState } from "react";
import { Image, Pressable, StyleSheet, Text, View, useWindowDimensions } from "react-native";
import { router } from "expo-router";
import { Button } from "@/components/Button";
import { BackButton } from "@/components/EduIcons";
import { Input } from "@/components/Input";
import { ScreenHeader, goBack } from "@/components/ScreenHeader";
import { Bandeau, Ecran } from "@/components/Ui";
import { api, messageErreur } from "@/lib/api";
import { descriptionAppareil, identifiantAppareil, ouvrirSession } from "@/lib/session";
import type { ProfilSession } from "@/lib/types";
import { colors } from "@/theme/colors";
import { fontFamily } from "@/theme/typography";

// Ratio réel du PNG (1448×1086).
const ILLUSTRATION_RATIO = 1448 / 1086;

/** « 12032005 » ou « 12/03/2005 » tapé au clavier → « 12/03/2005 », les barres se placent seules. */
function masquerDate(saisie: string): string {
  const chiffres = saisie.replace(/\D/g, "").slice(0, 8);
  return [chiffres.slice(0, 2), chiffres.slice(2, 4), chiffres.slice(4, 8)].filter(Boolean).join("/");
}

/** JJ/MM/AAAA → AAAA-MM-JJ (format du serveur), ou `null` si la date n'est pas complète. */
function dateIso(saisie: string): string | null {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(saisie);
  return m ? `${m[3]}-${m[2]}-${m[1]}` : null;
}

/**
 * Activer son compte. Le matricule seul ne suffit pas : l'étudiant prouve qu'il est bien lui par sa date de
 * naissance, ou, si son dossier ne la contient pas, par le code d'activation que la scolarité lui a remis. Il choisit
 * son mot de passe ; ce téléphone devient son appareil de pointage, et sa description est gardée par le serveur.
 */
export default function ActivationScreen() {
  const [matricule, setMatricule] = useState("");
  const [parCode, setParCode] = useState(false);
  const [dateNaissance, setDateNaissance] = useState("");
  const [code, setCode] = useState("");
  const [motDePasse, setMotDePasse] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [erreur, setErreur] = useState<string | null>(null);
  const [enCours, setEnCours] = useState(false);
  const { width } = useWindowDimensions();
  const largeurImage = Math.min(width * 0.56, 230);
  const hauteurImage = largeurImage / ILLUSTRATION_RATIO;
  const preuveSaisie = parCode ? code.trim().length > 0 : dateIso(dateNaissance) !== null;

  const activer = async () => {
    setErreur(null);
    if (motDePasse !== confirmation) {
      setErreur("La confirmation ne correspond pas au mot de passe.");
      return;
    }
    setEnCours(true);
    try {
      const preuve = parCode ? { code: code.trim() } : { dateNaissance: dateIso(dateNaissance) };
      const r = await api<{ token: string; profil: ProfilSession }>("auth/activation", {
        methode: "POST",
        corps: { matricule: matricule.trim(), ...preuve, motDePasse, identifiantAppareil: await identifiantAppareil(), appareilDecrit: descriptionAppareil() },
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
    <Ecran bas={40}>
      <BackButton onPress={goBack} />
      <View style={{ alignItems: "center", height: hauteurImage, marginTop: -8, marginBottom: 4 }}>
        <Image source={require("../assets/images/hero_compte_active.png")} style={{ width: largeurImage, height: hauteurImage }} resizeMode="contain" />
      </View>
      <View style={{ marginBottom: 18 }}>
        <ScreenHeader title="Activer mon compte" subtitle="Ce téléphone deviendra votre appareil de pointage." />
      </View>
      {erreur && <Bandeau texte={erreur} />}
      <Input label="Matricule reçu à l'inscription" maxLength={32} icon="id-card-outline" autoCapitalize="characters" autoCorrect={false} value={matricule} onChangeText={setMatricule} />
      {parCode ? (
        <Input label="Code d'activation remis par la scolarité" icon="keypad-outline" keyboardType="number-pad" maxLength={6} value={code} onChangeText={setCode} />
      ) : (
        <Input label="Date de naissance (JJ/MM/AAAA)" icon="calendar-outline" keyboardType="number-pad" value={dateNaissance} onChangeText={(t) => setDateNaissance(masquerDate(t))} />
      )}
      <Pressable onPress={() => setParCode(!parCode)} hitSlop={8} style={styles.bascule}>
        <Text style={styles.basculeTexte}>{parCode ? "Utiliser plutôt ma date de naissance" : "J'ai un code d'activation de la scolarité"}</Text>
      </Pressable>
      <Input label="Choisissez un mot de passe (8 caractères, lettres et chiffres)" icon="lock-closed-outline" secureTextEntry value={motDePasse} onChangeText={setMotDePasse} />
      <Input label="Confirmez le mot de passe" icon="lock-closed-outline" secureTextEntry value={confirmation} onChangeText={setConfirmation} />
      <Button label="Activer" icon="checkmark-circle-outline" loading={enCours} disabled={!matricule || !preuveSaisie || !motDePasse} onPress={activer} />
    </Ecran>
  );
}

const styles = StyleSheet.create({
  bascule: { alignSelf: "flex-start", marginTop: -4, marginBottom: 14 },
  basculeTexte: { fontFamily: fontFamily.bodySemiBold, fontSize: 13.5, color: colors.primary },
});
