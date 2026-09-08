import { useState } from "react";
import {
  Image,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import * as ImagePicker from "expo-image-picker";
import { Camera, ImagePlus, Paperclip, X } from "lucide-react-native";
import { useSession } from "@/lib/session";
import { useJustifications } from "@/lib/justifications";
import { JustificationStatus } from "@/data/justifications";
import { Input } from "@/components/Input";
import { Button } from "@/components/Button";
import { colors } from "@/theme/colors";
import { radius, shadowCard } from "@/theme/layout";
import { fontFamily, fontSize } from "@/theme/typography";

const STATUS_LABEL: Record<JustificationStatus, string> = {
  en_attente: "En attente",
  acceptee: "Acceptée",
  refusee: "Refusée",
};

const STATUS_TONE: Record<JustificationStatus, { fg: string; bg: string }> = {
  en_attente: { fg: colors.warning, bg: colors.warningSoft },
  acceptee: { fg: colors.success, bg: colors.successSoft },
  refusee: { fg: colors.danger, bg: colors.dangerSoft },
};

export default function JustificationsScreen() {
  const { student } = useSession();
  const { justifications, submit } = useJustifications(student?.matricule ?? null);

  const [absenceDate, setAbsenceDate] = useState("");
  const [reason, setReason] = useState("");
  const [attachmentUri, setAttachmentUri] = useState<string | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [confirmation, setConfirmation] = useState<string | null>(null);

  if (!student) return null;

  const openCamera = async () => {
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) return;
    const result = await ImagePicker.launchCameraAsync({ quality: 0.7 });
    if (!result.canceled && result.assets[0]?.uri) setAttachmentUri(result.assets[0].uri);
    setPickerOpen(false);
  };

  const openGallery = async () => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) return;
    const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], quality: 0.7 });
    if (!result.canceled && result.assets[0]?.uri) setAttachmentUri(result.assets[0].uri);
    setPickerOpen(false);
  };

  const send = () => {
    if (!absenceDate.trim() || !reason.trim()) return;
    submit({ absenceDate: absenceDate.trim(), reason: reason.trim(), attachmentUri: attachmentUri ?? undefined });
    setAbsenceDate("");
    setReason("");
    setAttachmentUri(null);
    setConfirmation("Demande envoyée — visible ci-dessous, en attente de traitement.");
    setTimeout(() => setConfirmation(null), 3000);
  };

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
          <Text style={styles.header}>Justifications</Text>
          <Text style={styles.subheader}>Vos demandes et leur statut.</Text>

          <View style={[styles.formCard, shadowCard]}>
            <Text style={styles.formTitle}>Justifier une absence</Text>
            <Input
              label="Date de l'absence"
              value={absenceDate}
              onChangeText={setAbsenceDate}
              placeholder="ex. 18 Novembre 2024 (Matin)"
            />
            <Input
              label="Motif"
              value={reason}
              onChangeText={setReason}
              placeholder="ex. Rendez-vous médical"
              style={styles.inputMultiline}
              multiline
            />

            <Text style={styles.attachLabel}>Document justificatif (optionnel)</Text>
            {attachmentUri ? (
              <View style={styles.attachmentPreview}>
                <Image source={{ uri: attachmentUri }} style={styles.thumbnail} />
                <Text style={styles.attachmentText} numberOfLines={1}>
                  Document ajouté
                </Text>
                <Pressable onPress={() => setAttachmentUri(null)} hitSlop={8}>
                  <X size={16} color={colors.inkMuted} />
                </Pressable>
              </View>
            ) : pickerOpen ? (
              <View style={styles.pickerRow}>
                <Pressable
                  style={({ pressed }) => [styles.pickerOption, pressed && styles.pressed]}
                  onPress={openCamera}
                >
                  <Camera size={18} color={colors.accent} />
                  <Text style={styles.pickerOptionText}>Prendre une photo</Text>
                </Pressable>
                <Pressable
                  style={({ pressed }) => [styles.pickerOption, pressed && styles.pressed]}
                  onPress={openGallery}
                >
                  <ImagePlus size={18} color={colors.accent} />
                  <Text style={styles.pickerOptionText}>Choisir dans la galerie</Text>
                </Pressable>
              </View>
            ) : (
              <Pressable
                style={({ pressed }) => [styles.attachButton, pressed && styles.pressed]}
                onPress={() => setPickerOpen(true)}
              >
                <Paperclip size={16} color={colors.accent} />
                <Text style={styles.attachButtonText}>Joindre un document</Text>
              </Pressable>
            )}

            <Button label="Envoyer la demande" onPress={send} style={styles.submitButton} />
            {confirmation && <Text style={styles.confirmation}>{confirmation}</Text>}
          </View>

          <Text style={styles.listTitle}>Historique</Text>
          {justifications.length === 0 && (
            <View style={[styles.emptyCard, shadowCard]}>
              <Text style={styles.emptyText}>Aucune demande envoyée pour le moment.</Text>
            </View>
          )}
          {justifications.map((j) => {
            const tone = STATUS_TONE[j.status];
            return (
              <View key={j.id} style={[styles.card, shadowCard]}>
                <View style={styles.cardHeader}>
                  <Text style={styles.cardDate}>{j.absenceDate}</Text>
                  <View style={[styles.statusBadge, { backgroundColor: tone.bg }]}>
                    <Text style={[styles.statusText, { color: tone.fg }]}>
                      {STATUS_LABEL[j.status]}
                    </Text>
                  </View>
                </View>
                <Text style={styles.cardReason}>{j.reason}</Text>
                <View style={styles.cardFooter}>
                  <Text style={styles.cardMeta}>Soumis {j.submitted}</Text>
                  {j.attachmentUri ? (
                    <Image source={{ uri: j.attachmentUri }} style={styles.historyThumbnail} />
                  ) : (
                    j.attachments > 0 && (
                      <View style={styles.attachmentTag}>
                        <Paperclip size={11} color={colors.inkMuted} />
                        <Text style={styles.attachmentTagText}>
                          {j.attachments} pièce{j.attachments > 1 ? "s" : ""}
                        </Text>
                      </View>
                    )
                  )}
                </View>
              </View>
            );
          })}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  pressed: { opacity: 0.92, transform: [{ scale: 0.98 }] },
  safe: { flex: 1, backgroundColor: colors.paper },
  flex: { flex: 1 },
  container: { padding: 20, paddingBottom: 40 },
  header: { fontFamily: fontFamily.displaySemiBold, fontSize: fontSize.xl, color: colors.ink },
  subheader: {
    fontFamily: fontFamily.body,
    fontSize: fontSize.sm,
    color: colors.inkMuted,
    marginTop: 2,
    marginBottom: 20,
  },
  formCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    padding: 16,
    borderWidth: 1,
    borderColor: colors.border,
    marginBottom: 24,
  },
  formTitle: {
    fontFamily: fontFamily.bodySemiBold,
    fontSize: fontSize.base,
    color: colors.ink,
    marginBottom: 14,
  },
  inputMultiline: { minHeight: 64, textAlignVertical: "top" },
  attachLabel: {
    fontFamily: fontFamily.bodySemiBold,
    fontSize: fontSize.sm,
    color: colors.inkMuted,
    marginBottom: 8,
  },
  attachButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    borderWidth: 1.5,
    borderColor: colors.border,
    borderStyle: "dashed",
    borderRadius: radius.md,
    paddingVertical: 12,
  },
  attachButtonText: { fontFamily: fontFamily.bodyMedium, fontSize: fontSize.sm, color: colors.accent },
  pickerRow: { gap: 8 },
  pickerOption: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingVertical: 12,
    paddingHorizontal: 14,
    backgroundColor: colors.paper,
  },
  pickerOptionText: { fontFamily: fontFamily.bodyMedium, fontSize: fontSize.sm, color: colors.ink },
  attachmentPreview: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    padding: 8,
  },
  thumbnail: { width: 40, height: 40, borderRadius: radius.sm },
  attachmentText: { flex: 1, fontFamily: fontFamily.bodyMedium, fontSize: fontSize.sm, color: colors.ink },
  submitButton: { marginTop: 16 },
  confirmation: {
    marginTop: 10,
    fontFamily: fontFamily.bodyMedium,
    fontSize: fontSize.xs,
    color: colors.success,
  },
  listTitle: {
    fontFamily: fontFamily.bodySemiBold,
    fontSize: fontSize.sm,
    color: colors.ink,
    marginBottom: 10,
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    padding: 14,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: colors.border,
    gap: 4,
  },
  cardHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  cardDate: { fontFamily: fontFamily.bodySemiBold, fontSize: fontSize.sm, color: colors.ink },
  statusBadge: { borderRadius: radius.sm, paddingHorizontal: 8, paddingVertical: 4 },
  statusText: { fontFamily: fontFamily.bodyBold, fontSize: 11 },
  cardReason: { fontFamily: fontFamily.body, fontSize: fontSize.sm, color: colors.ink },
  cardFooter: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: 2 },
  cardMeta: { fontFamily: fontFamily.body, fontSize: fontSize.xs, color: colors.inkMuted },
  historyThumbnail: { width: 28, height: 28, borderRadius: 6 },
  attachmentTag: { flexDirection: "row", alignItems: "center", gap: 4 },
  attachmentTagText: { fontFamily: fontFamily.body, fontSize: fontSize.xs, color: colors.inkMuted },
  emptyCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    padding: 20,
    borderWidth: 1,
    borderColor: colors.border,
  },
  emptyText: { fontFamily: fontFamily.body, fontSize: fontSize.sm, color: colors.inkMuted },
});
