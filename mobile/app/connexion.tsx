import { useState } from "react";
import { Animated, Image, KeyboardAvoidingView, Platform, Pressable, StyleSheet, Text, View, useWindowDimensions } from "react-native";
import { router } from "expo-router";
import { LinearGradient } from "expo-linear-gradient";
import { Apparition, Flottement, PAS_CASCADE, useSecousse } from "@/components/Animations";
import { Button } from "@/components/Button";
import { Input } from "@/components/Input";
import { Bandeau, Ecran } from "@/components/Ui";
import { api, messageErreur } from "@/lib/api";
import { descriptionAppareil, identifiantAppareil, ouvrirSession } from "@/lib/session";
import type { ProfilSession } from "@/lib/types";
import { colors } from "@/theme/colors";
import { SCREEN_PADDING } from "@/theme/layout";
import { fontFamily } from "@/theme/typography";

// Ratio réel du PNG (1570×1001) : l'illustration porte déjà son propre halo bleu.
const ILLUSTRATION_RATIO = 1570 / 1001;
// Logo eduKa (1849×851) : hauteur fixe, largeur dérivée du ratio réel.
const LOGO_RATIO = 1849 / 851;
const LOGO_HAUTEUR = 52;
// colors.paper (#F4F6FB) en transparences, pour fondre le bas de l'image dans le fond.
const FOND_TRANSPARENT = "rgba(244,246,251,0)";
const FOND_VOILE = "rgba(244,246,251,0.96)";

/** CU1 - S'authentifier (Étudiant ou Enseignant : la Scolarité et la Direction n'ont que le web). */
export default function ConnexionScreen() {
  const [identifiant, setIdentifiant] = useState("");
  const [motDePasse, setMotDePasse] = useState("");
  const [erreur, setErreur] = useState<string | null>(null);
  const [enCours, setEnCours] = useState(false);
  const { width } = useWindowDimensions();
  const secousse = useSecousse();
  const largeurImage = Math.min(width * 0.94, 440);
  const hauteurImage = largeurImage / ILLUSTRATION_RATIO;
  const hauteurFondu = hauteurImage * 0.48;

  const connecter = async () => {
    setErreur(null);
    setEnCours(true);
    try {
      const r = await api<{ token: string; profil: ProfilSession }>("auth/connexion", {
        methode: "POST",
        // L'identifiant d'installation et la description du téléphone servent à l'alerte « nouvel appareil ».
        corps: { identifiant: identifiant.trim(), motDePasse, client: "mobile", identifiantAppareil: await identifiantAppareil(), appareilDecrit: descriptionAppareil() },
      });
      ouvrirSession(r.token, r.profil);
      router.replace("/");
    } catch (e) {
      setErreur(messageErreur(e));
      secousse.secouer();
    } finally {
      setEnCours(false);
    }
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <Ecran bas={40}>
        {/* Entrée en cascade : logo, illustration, titre, puis le formulaire. */}
        <Apparition decalage={-12}>
          <Image source={require("../assets/images/logo_eduka.png")} style={styles.logo} resizeMode="contain" />
        </Apparition>
        <Apparition delai={PAS_CASCADE} decalage={28} duree={700} style={[styles.hero, { height: hauteurImage }]}>
          <Flottement amplitude={5} duree={3000}>
            <Image
              source={require("../assets/images/hero_connexion_etudiants.png")}
              style={{ width: largeurImage, height: hauteurImage }}
              resizeMode="contain"
            />
          </Flottement>
          {/* Le PNG est coupé net au niveau des bustes : un fondu vers le fond de l'écran efface cette coupure. */}
          <LinearGradient
            pointerEvents="none"
            colors={[FOND_TRANSPARENT, FOND_VOILE, colors.paper]}
            locations={[0, 0.6, 1]}
            style={[styles.fondu, { height: hauteurFondu }]}
          />
        </Apparition>
        <Apparition delai={3 * PAS_CASCADE} style={[styles.entete, { marginTop: -hauteurFondu * 0.36 }]}>
          <Text style={styles.titre}>Connexion</Text>
          <Text style={styles.sous}>Étudiant ou enseignant du CFI-CIRAS</Text>
        </Apparition>
        {/* Identifiants refusés : le formulaire « secoue », comme un non de la tête. */}
        <Animated.View style={secousse.style}>
          {erreur && <Bandeau texte={erreur} />}
          <Apparition delai={4 * PAS_CASCADE}>
            <Input label="Identifiant (matricule)" icon="person-outline" autoCapitalize="characters" autoCorrect={false} value={identifiant} onChangeText={setIdentifiant} />
          </Apparition>
          <Apparition delai={5 * PAS_CASCADE}>
            <Input label="Mot de passe" icon="lock-closed-outline" secureTextEntry value={motDePasse} onChangeText={setMotDePasse} onSubmitEditing={connecter} />
          </Apparition>
          <Apparition delai={6 * PAS_CASCADE}>
            <Button label="Se connecter" icon="log-in-outline" loading={enCours} disabled={!identifiant || !motDePasse} onPress={connecter} />
          </Apparition>
        </Animated.View>

        <Apparition delai={7 * PAS_CASCADE}>
          <Pressable onPress={() => router.push("/mot-de-passe-oublie")} style={styles.lien}>
            <Text style={styles.lienTexte}>Mot de passe oublié ?</Text>
          </Pressable>
        </Apparition>

        <Apparition delai={8 * PAS_CASCADE} style={styles.activation}>
          <Text style={styles.activationTitre}>Nouvel étudiant ?</Text>
          <Text style={styles.activationTexte}>Activez votre compte avec le matricule reçu à l&apos;inscription et votre numéro de téléphone.</Text>
          <Button label="Activer mon compte" variant="outline" icon="sparkles-outline" onPress={() => router.push("/activation")} style={{ marginTop: 12 }} />
        </Apparition>
      </Ecran>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  logo: { width: LOGO_HAUTEUR * LOGO_RATIO, height: LOGO_HAUTEUR, marginTop: 16 },
  // Pleine largeur (même débord que components/Chips.tsx), image calée à droite.
  hero: { marginHorizontal: -SCREEN_PADDING, marginTop: 4, alignItems: "flex-end" },
  fondu: { position: "absolute", left: 0, right: 0, bottom: 0 },
  entete: { marginBottom: 24 },
  titre: { fontFamily: fontFamily.bodyBold, fontSize: 28, color: colors.ink, letterSpacing: -0.5 },
  sous: { fontFamily: fontFamily.body, fontSize: 14.5, color: colors.inkSecondary, marginTop: 4 },
  lien: { alignSelf: "center", paddingVertical: 16 },
  lienTexte: { fontFamily: fontFamily.bodySemiBold, fontSize: 14.5, color: colors.primary },
  activation: { marginTop: 8, padding: 16, borderRadius: 18, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.borderLight },
  activationTitre: { fontFamily: fontFamily.bodyBold, fontSize: 16, color: colors.ink },
  activationTexte: { fontFamily: fontFamily.body, fontSize: 13.5, color: colors.inkSecondary, marginTop: 4, lineHeight: 19 },
});
