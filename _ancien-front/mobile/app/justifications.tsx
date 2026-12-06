import { useEffect, useState } from "react";
import { Image, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useLocalSearchParams } from "expo-router";
import * as ImagePicker from "expo-image-picker";
import { Ionicons } from "@expo/vector-icons";
import { useSession } from "@/lib/session";
import { useJustifications } from "@/lib/justifications";
import { JustificationStatus } from "@/data/justifications";
import { ScreenHeader } from "@/components/ScreenHeader";
import { Input } from "@/components/Input";
import { Button } from "@/components/Button";
import { EmptyState } from "@/components/EmptyState";
import { colors } from "@/theme/colors";
import { radius, SCREEN_PADDING, shadowCard } from "@/theme/layout";
import { fontFamily } from "@/theme/typography";

const STATUS: Record<JustificationStatus, { label: string; fg: string; bg: string }> = {
  en_attente: { label: "En attente", fg: colors.warningInk, bg: colors.warningSoft },
  acceptee: { label: "Acceptée", fg: colors.successInk, bg: colors.successSoft },
  refusee: { label: "Refusée", fg: colors.dangerInk, bg: colors.dangerSoft },
};

const REASONS = ["Rendez-vous médical", "Maladie", "Problème de transport", "Convocation officielle", "Raison familiale"];

// Écran poussé (plus un onglet depuis la refonte : l'onglet Présences a pris
// sa place). Ouvert depuis une absence de l'historique, il arrive pré-rempli
// avec la séance concernée et rattache la demande à cette occurrence.
export default function JustificationsScreen() {
  const { student, hydrated } = useSession();
  const params = useLocalSearchParams<{ occurrence?: string; label?: string }>();
  const { justifications, submit } = useJustifications(student?.matricule ?? null);

  const [absenceDate, setAbsenceDate] = useState(params.label ?? "");
  const [occurrenceKey, setOccurrenceKey] = useState<string | undefined>(params.occurrence);
  const [reason, setReason] = useState("");
  const [attachmentUri, setAttachmentUri] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirmation, setConfirmation] = useState<string | null>(null);

  useEffect(() => {
    if (params.label) setAbsenceDate(params.label);
    setOccurrenceKey(params.occurrence);
  }, [params.label, params.occurrence]);

  if (!hydrated) return null;

  const pick = async (source: "camera" | "gallery") => {
    const perm =
      source === "camera"
        ? await ImagePicker.requestCameraPermissionsAsync()
        : await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) return;
    const result =
      source === "camera"
        ? await ImagePicker.launchCameraAsync({ quality: 0.7 })
        : await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], quality: 0.7 });
    if (!result.canceled && result.assets[0]?.uri) setAttachmentUri(result.assets[0].uri);
  };

  const send = () => {
    if (!absenceDate.trim() || !reason.trim()) {
      setError("Indiquez la séance ou la date concernée et le motif.");
      return;
    }
    submit({
      absenceDate: absenceDate.trim(),
      reason: reason.trim(),
      attachmentUri: attachmentUri ?? undefined,
      occurrenceKey,
    });
    setAbsenceDate("");
    setReason("");
    setAttachmentUri(null);
    setOccurrenceKey(undefined);
    setError(null);
    setConfirmation("Demande envoyée - elle apparaît dans l'historique, en attente de traitement.");
    setTimeout(() => setConfirmation(null), 3500);
  };

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
          <ScreenHeader back title="Justifications" subtitle="Justifiez une absence et suivez vos demandes." />

          <View style={[styles.card, shadowCard]}>
            <Text style={styles.cardTitle}>Nouvelle demande</Text>
            <Input
              label="Séance ou date concernée"
              icon="calendar-outline"
              value={absenceDate}
              onChangeText={(v) => {
                setAbsenceDate(v);
                setOccurrenceKey(undefined);
              }}
              placeholder="ex. Lundi 8 septembre · 08h00"
              multiline
              style={styles.dateInput}
            />

            <Text style={styles.label}>Motif</Text>
            <View style={styles.reasons}>
              {REASONS.map((r) => {
                const active = reason === r;
                return (
                  <Pressable
                    key={r}
                    onPress={() => setReason(r)}
                    style={({ pressed }) => [styles.reasonChip, active && styles.reasonChipActive, pressed && { opacity: 0.85 }]}
                  >
                    <Text style={[styles.reasonText, active && styles.reasonTextActive]}>{r}</Text>
                  </Pressable>
                );
              })}
            </View>
            <Input label="Précisions" icon="create-outline" value={reason} onChangeText={setReason} placeholder="Ou décrivez le motif" multiline />

            <Text style={styles.label}>Justificatif (optionnel)</Text>
            {attachmentUri ? (
              <View style={styles.attachment}>
                <Image source={{ uri: attachmentUri }} style={styles.thumb} />
                <Text style={styles.attachmentText}>Document ajouté</Text>
                <Pressable onPress={() => setAttachmentUri(null)} hitSlop={8} accessibilityLabel="Retirer le document">
                  <Ionicons name="close-circle" size={22} color={colors.inkMuted} />
                </Pressable>
              </View>
            ) : (
              <View style={styles.pickRow}>
                <Pressable onPress={() => pick("camera")} style={({ pressed }) => [styles.pick, pressed && { opacity: 0.8 }]}>
                  <Ionicons name="camera-outline" size={22} color={colors.primary} />
                  <Text style={styles.pickText}>Photo</Text>
                </Pressable>
                <Pressable onPress={() => pick("gallery")} style={({ pressed }) => [styles.pick, pressed && { opacity: 0.8 }]}>
                  <Ionicons name="images-outline" size={22} color={colors.primary} />
                  <Text style={styles.pickText}>Galerie</Text>
                </Pressable>
              </View>
            )}

            {error && <Text style={styles.error}>{error}</Text>}
            <Button label="Envoyer la demande" icon="paper-plane-outline" onPress={send} style={{ marginTop: 18 }} />
            {confirmation && (
              <View style={styles.confirmation}>
                <Ionicons name="checkmark-circle" size={18} color={colors.successInk} />
                <Text style={styles.confirmationText}>{confirmation}</Text>
              </View>
            )}
          </View>

          <Text style={styles.sectionTitle}>Historique</Text>
          {justifications.length === 0 ? (
            <EmptyState icon="document-text-outline" title="Aucune demande pour le moment" />
          ) : (
            justifications.map((j) => {
              const s = STATUS[j.status];
              return (
                <View key={j.id} style={[styles.item, shadowCard]}>
                  <View style={styles.itemIcon}>
                    <Ionicons name="document-text-outline" size={20} color={colors.primary} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.itemTitle}>{j.reason}</Text>
                    <Text style={styles.itemMeta}>{j.absenceDate}</Text>
                    <Text style={styles.itemMeta}>Soumise {j.submitted.toLowerCase()}</Text>
                  </View>
                  <View style={{ alignItems: "flex-end", gap: 8 }}>
                    <View style={[styles.pill, { backgroundColor: s.bg }]}>
                      <Text style={[styles.pillText, { color: s.fg }]}>{s.label}</Text>
                    </View>
                    {j.attachmentUri ? (
                      <Image source={{ uri: j.attachmentUri }} style={styles.historyThumb} />
                    ) : j.attachments > 0 ? (
                      <View style={styles.attachTag}>
                        <Ionicons name="attach" size={14} color={colors.inkMuted} />
                        <Text style={styles.itemMeta}>{j.attachments}</Text>
                      </View>
                    ) : null}
                  </View>
                </View>
              );
            })
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.paper },
  container: { paddingHorizontal: SCREEN_PADDING, paddingTop: 12, paddingBottom: 40 },
  card: { backgroundColor: colors.surface, borderRadius: radius.xl, padding: 18 },
  cardTitle: { fontFamily: fontFamily.bodyBold, fontSize: 18, color: colors.ink, marginBottom: 14 },
  label: { fontFamily: fontFamily.bodySemiBold, fontSize: 13.5, color: colors.inkSecondary, marginBottom: 8 },
  dateInput: { minHeight: 44 },
  reasons: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginBottom: 12 },
  reasonChip: { borderRadius: radius.full, paddingHorizontal: 12, paddingVertical: 7, backgroundColor: colors.surfaceMuted },
  reasonChipActive: { backgroundColor: colors.primary },
  reasonText: { fontFamily: fontFamily.bodyMedium, fontSize: 13, color: colors.inkSecondary },
  reasonTextActive: { color: colors.white },
  pickRow: { flexDirection: "row", gap: 10 },
  pick: {
    flex: 1,
    alignItems: "center",
    gap: 6,
    paddingVertical: 16,
    borderRadius: radius.lg,
    borderWidth: 1.5,
    borderStyle: "dashed",
    borderColor: colors.primaryLight,
    backgroundColor: colors.primarySoft,
  },
  pickText: { fontFamily: fontFamily.bodySemiBold, fontSize: 13.5, color: colors.primary },
  attachment: { flexDirection: "row", alignItems: "center", gap: 12, backgroundColor: colors.surfaceMuted, borderRadius: radius.md, padding: 8 },
  thumb: { width: 46, height: 46, borderRadius: radius.sm },
  attachmentText: { flex: 1, fontFamily: fontFamily.bodyMedium, fontSize: 14, color: colors.ink },
  error: { fontFamily: fontFamily.bodyMedium, fontSize: 12.5, color: colors.danger, marginTop: 12 },
  confirmation: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginTop: 12,
    backgroundColor: colors.successSoft,
    borderRadius: radius.md,
    padding: 10,
  },
  confirmationText: { flex: 1, fontFamily: fontFamily.bodyMedium, fontSize: 12.5, color: colors.successInk },
  sectionTitle: { fontFamily: fontFamily.bodyBold, fontSize: 21, color: colors.ink, marginTop: 26, marginBottom: 12 },
  item: { flexDirection: "row", gap: 12, backgroundColor: colors.surface, borderRadius: radius.lg, padding: 14, marginBottom: 10 },
  itemIcon: { width: 42, height: 42, borderRadius: 12, backgroundColor: colors.primarySoft, alignItems: "center", justifyContent: "center" },
  itemTitle: { fontFamily: fontFamily.bodySemiBold, fontSize: 15, color: colors.ink },
  itemMeta: { fontFamily: fontFamily.body, fontSize: 12.5, color: colors.inkMuted, marginTop: 2 },
  pill: { borderRadius: radius.full, paddingHorizontal: 10, paddingVertical: 4 },
  pillText: { fontFamily: fontFamily.bodySemiBold, fontSize: 12 },
  historyThumb: { width: 32, height: 32, borderRadius: 8 },
  attachTag: { flexDirection: "row", alignItems: "center", gap: 2 },
});
