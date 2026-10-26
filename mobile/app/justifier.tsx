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
import { preparerPhoto } from "@/lib/photos";
import { colors } from "@/theme/colors";
import { radius } from "@/theme/layout";
import { fontFamily } from "@/theme/typography";

type Piece = { uri: string; nom: string; type: string };

/** Même limite que le serveur (`NB_MAX_PIECES`) : un justificatif compte au plus 5 photos. */
const NB_MAX_PIECES = 5;

/** CU4 — Justifier une absence : motif et pièce jointe, soumis à la Scolarité. */
export default function JustifierScreen() {
  const { presenceId, libelle } = useLocalSearchParams<{ presenceId: string; libelle?: string }>();
  const [motif, setMotif] = useState("");
  const [pieces, setPieces] = useState<Piece[]>([]);
  const [erreur, setErreur] = useState<string | null>(null);
  const [enCours, setEnCours] = useState(false);
  const [preparation, setPreparation] = useState(false);

  const choisir = async (source: "camera" | "galerie") => {
    setErreur(null);
    if (source === "camera") {
      const permission = await ImagePicker.requestCameraPermissionsAsync();
      if (!permission.granted) {
        setErreur("Accès à la caméra refusé.");
        return;
      }
    }
    const restant = NB_MAX_PIECES - pieces.length;
    if (restant <= 0) return;
    // La galerie permet d'en cocher plusieurs d'un coup ; l'appareil photo en prend une à la fois.
    const options: ImagePicker.ImagePickerOptions = { mediaTypes: ["images"], quality: 1, ...(source === "galerie" && { allowsMultipleSelection: true, selectionLimit: restant }) };
    const r = source === "camera" ? await ImagePicker.launchCameraAsync(options) : await ImagePicker.launchImageLibraryAsync(options);
    if (r.canceled || r.assets.length === 0) return;
    setPreparation(true);
    try {
      // Chaque photo est réduite et convertie en JPEG avant l'envoi (voir lib/photos.ts) : quelques centaines de Ko.
      const ajoutees = await Promise.all(r.assets.slice(0, restant).map((a, i) => preparerPhoto(a, a.fileName ?? `justificatif-${pieces.length + i + 1}`)));
      setPieces((courantes) => [...courantes, ...ajoutees]);
    } catch {
      setErreur("Impossible de préparer cette photo. Essayez-en une autre.");
    } finally {
      setPreparation(false);
    }
  };

  const envoyer = async () => {
    if (pieces.length === 0) return;
    setErreur(null);
    setEnCours(true);
    const formulaire = new FormData();
    formulaire.append("motif", motif);
    // React Native accepte un fichier décrit par { uri, name, type } dans FormData ; le même champ, répété, porte toutes les pièces.
    for (const p of pieces) formulaire.append("fichiers", { uri: p.uri, name: p.nom, type: p.type } as unknown as Blob);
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
        <Text style={styles.label}>
          Pièces justificatives (photos) · {pieces.length}/{NB_MAX_PIECES}
        </Text>
        {pieces.length > 0 && (
          <View style={styles.grille}>
            {pieces.map((p, i) => (
              <View key={`${p.uri}-${i}`} style={styles.vignette}>
                <Image source={{ uri: p.uri }} style={styles.vignetteImage} />
                <Pressable onPress={() => setPieces(pieces.filter((_, j) => j !== i))} style={styles.retirer} accessibilityLabel={`Retirer la photo ${i + 1}`}>
                  <Ionicons name="close" size={16} color={colors.white} />
                </Pressable>
              </View>
            ))}
          </View>
        )}
        {pieces.length < NB_MAX_PIECES && (
          <View style={styles.choix}>
            <Button label={pieces.length === 0 ? "Photographier" : "Photo suivante"} variant="outline" icon="camera-outline" onPress={() => choisir("camera")} style={{ flex: 1 }} />
            <Button label="Galerie" variant="outline" icon="images-outline" onPress={() => choisir("galerie")} style={{ flex: 1 }} />
          </View>
        )}
        <Button label={preparation ? "Préparation des photos…" : "Envoyer à la Scolarité"} icon="send-outline" loading={enCours || preparation} disabled={!motif.trim() || pieces.length === 0 || preparation} onPress={envoyer} style={{ marginTop: 20 }} />
      </Ecran>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  label: { fontFamily: fontFamily.bodySemiBold, fontSize: 13.5, color: colors.inkSecondary, marginBottom: 8 },
  choix: { flexDirection: "row", gap: 10 },
  grille: { flexDirection: "row", flexWrap: "wrap", gap: 10, marginBottom: 12 },
  vignette: { width: "31%", aspectRatio: 1, borderRadius: radius.lg, overflow: "hidden" },
  vignetteImage: { width: "100%", height: "100%", backgroundColor: colors.surfaceMuted },
  retirer: { position: "absolute", top: 6, right: 6, width: 28, height: 28, borderRadius: 14, backgroundColor: "rgba(15,23,42,0.65)", alignItems: "center", justifyContent: "center" },
});
