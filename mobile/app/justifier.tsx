import { useState } from "react";
import { Image, KeyboardAvoidingView, Platform, Pressable, StyleSheet, Text, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import * as ImagePicker from "expo-image-picker";
import { Ionicons } from "@expo/vector-icons";
import { Button } from "@/components/Button";
import { Input } from "@/components/Input";
import { ScreenHeader } from "@/components/ScreenHeader";
import { Bandeau, Ecran } from "@/components/Ui";
import { api, messageErreur } from "@/lib/api";
import { colors } from "@/theme/colors";
import { radius } from "@/theme/layout";
import { fontFamily } from "@/theme/typography";

type Piece = { uri: string; nom: string; type: string };

/** CU4 — Justifier une absence : motif et pièce jointe, soumis à la Scolarité. */
export default function JustifierScreen() {
  const { presenceId, libelle } = useLocalSearchParams<{ presenceId: string; libelle?: string }>();
  const [motif, setMotif] = useState("");
  const [piece, setPiece] = useState<Piece | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const [enCours, setEnCours] = useState(false);

  const choisir = async (source: "camera" | "galerie") => {
    setErreur(null);
    if (source === "camera") {
      const permission = await ImagePicker.requestCameraPermissionsAsync();
      if (!permission.granted) {
        setErreur("Accès à la caméra refusé.");
        return;
      }
    }
    const options: ImagePicker.ImagePickerOptions = { mediaTypes: ["images"], quality: 0.6 };
    const r = source === "camera" ? await ImagePicker.launchCameraAsync(options) : await ImagePicker.launchImageLibraryAsync(options);
    if (r.canceled || !r.assets[0]) return;
    const a = r.assets[0];
    const type = a.mimeType && ["image/jpeg", "image/png", "image/webp"].includes(a.mimeType) ? a.mimeType : "image/jpeg";
    setPiece({ uri: a.uri, nom: a.fileName ?? `justificatif.${type.split("/")[1]}`, type });
  };

  const envoyer = async () => {
    if (!piece) return;
    setErreur(null);
    setEnCours(true);
    const formulaire = new FormData();
    formulaire.append("motif", motif);
    // React Native accepte un fichier décrit par { uri, name, type } dans FormData.
    formulaire.append("fichier", { uri: piece.uri, name: piece.nom, type: piece.type } as unknown as Blob);
    try {
      await api(`presences/${presenceId}/justificatif`, { methode: "POST", formulaire });
      router.back();
    } catch (e) {
      setErreur(messageErreur(e));
    } finally {
      setEnCours(false);
    }
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <Ecran bas={40}>
        <ScreenHeader back title="Justifier une absence" subtitle={libelle} />
        {erreur && <Bandeau texte={erreur} />}
        <Input label="Motif" icon="chatbubble-ellipses-outline" multiline value={motif} onChangeText={setMotif} placeholder="Ex. consultation médicale" />
        <Text style={styles.label}>Pièce justificative (photo)</Text>
        {piece ? (
          <View style={styles.apercu}>
            <Image source={{ uri: piece.uri }} style={styles.image} />
            <Pressable onPress={() => setPiece(null)} style={styles.retirer} accessibilityLabel="Retirer la pièce">
              <Ionicons name="close" size={18} color={colors.white} />
            </Pressable>
          </View>
        ) : (
          <View style={styles.choix}>
            <Button label="Photographier" variant="outline" icon="camera-outline" onPress={() => choisir("camera")} style={{ flex: 1 }} />
            <Button label="Galerie" variant="outline" icon="images-outline" onPress={() => choisir("galerie")} style={{ flex: 1 }} />
          </View>
        )}
        <Button label="Envoyer à la Scolarité" icon="send-outline" loading={enCours} disabled={!motif.trim() || !piece} onPress={envoyer} style={{ marginTop: 20 }} />
      </Ecran>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  label: { fontFamily: fontFamily.bodySemiBold, fontSize: 13.5, color: colors.inkSecondary, marginBottom: 8 },
  choix: { flexDirection: "row", gap: 10 },
  apercu: { borderRadius: radius.lg, overflow: "hidden" },
  image: { width: "100%", height: 260, backgroundColor: colors.surfaceMuted },
  retirer: { position: "absolute", top: 10, right: 10, width: 34, height: 34, borderRadius: 17, backgroundColor: "rgba(15,23,42,0.6)", alignItems: "center", justifyContent: "center" },
});
