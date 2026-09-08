import { useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import * as ImagePicker from "expo-image-picker";
import {
  Bell,
  CalendarDays,
  Camera,
  ChevronRight,
  FileText,
  GraduationCap,
  HelpCircle,
  ImagePlus,
  Info,
  LogOut,
  Phone,
  ShieldCheck,
  User as UserIcon,
} from "lucide-react-native";
import { router } from "expo-router";
import { useSession } from "@/lib/session";
import { useAttendance } from "@/lib/attendance";
import { useJustifications } from "@/lib/justifications";
import { useAvatar } from "@/lib/avatar";
import { notifications } from "@/data/notifications";
import { Button } from "@/components/Button";
import { StudentIDCard } from "@/components/StudentIDCard";
import { InfoModal } from "@/components/InfoModal";
import { colors } from "@/theme/colors";
import { radius, shadowCard } from "@/theme/layout";
import { fontFamily, fontSize } from "@/theme/typography";

const HELP_TEXT =
  "Pour toute question sur votre emploi du temps, vos absences ou l'utilisation de l'application, contactez le secrétariat de la Scolarité de votre établissement. eduKa Étudiant est un outil de consultation : les décisions (validation d'une absence, changement d'emploi du temps) restent prises par l'administration.";
const PRIVACY_TEXT =
  "eduKa Étudiant n'a pas de serveur : toutes vos informations (session, justifications, photo de profil, présences scannées) restent stockées uniquement sur cet appareil, dans l'application. Rien n'est transmis automatiquement à votre établissement. Contactez la Scolarité pour toute question sur le traitement de vos données académiques.";
const ABOUT_TEXT =
  "eduKa Étudiant — version 1.0.0.\n\nApplication conçue pour donner à chaque étudiant un accès direct à son emploi du temps, à ses justifications d'absence et à la validation de sa présence en cours.";

type ModalKey = "aide" | "confidentialite" | "apropos" | null;

export default function ProfilScreen() {
  const { student, logout } = useSession();
  const { validatedSessionIds } = useAttendance(student?.matricule ?? null);
  const { justifications } = useJustifications(student?.matricule ?? null);
  const { uri: photoUri, save: saveAvatar } = useAvatar(student?.matricule ?? null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [modal, setModal] = useState<ModalKey>(null);

  if (!student) return null;

  const pendingJustifications = justifications.filter((j) => j.status === "en_attente").length;
  const myNotifications = notifications.filter((n) => n.matricule === student.matricule).length;

  const openCamera = async () => {
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) return;
    const result = await ImagePicker.launchCameraAsync({ allowsEditing: true, aspect: [1, 1], quality: 0.8 });
    if (!result.canceled && result.assets[0]?.uri) saveAvatar(result.assets[0].uri);
    setPickerOpen(false);
  };

  const openGallery = async () => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) return;
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.8,
    });
    if (!result.canceled && result.assets[0]?.uri) saveAvatar(result.assets[0].uri);
    setPickerOpen(false);
  };

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <ScrollView contentContainerStyle={styles.container}>
        <Text style={styles.header}>Profil</Text>

        <View style={styles.cardWrap}>
          <StudentIDCard student={student} photoUri={photoUri} onEditPhoto={() => setPickerOpen(true)} />
        </View>

        {pickerOpen && (
          <View style={styles.pickerRow}>
            <Pressable
              style={({ pressed }) => [styles.pickerOption, shadowCard, pressed && styles.pressed]}
              onPress={openCamera}
            >
              <Camera size={18} color={colors.accent} />
              <Text style={styles.pickerOptionText}>Prendre une photo</Text>
            </Pressable>
            <Pressable
              style={({ pressed }) => [styles.pickerOption, shadowCard, pressed && styles.pressed]}
              onPress={openGallery}
            >
              <ImagePlus size={18} color={colors.accent} />
              <Text style={styles.pickerOptionText}>Choisir dans la galerie</Text>
            </Pressable>
            <Pressable style={styles.pickerCancel} onPress={() => setPickerOpen(false)}>
              <Text style={styles.pickerCancelText}>Annuler</Text>
            </Pressable>
          </View>
        )}

        <View style={styles.statsRow}>
          <View style={[styles.statTile, shadowCard]}>
            <Text style={styles.statValue}>{validatedSessionIds.length}</Text>
            <Text style={styles.statLabel}>Présences</Text>
          </View>
          <View style={[styles.statTile, shadowCard]}>
            <Text style={styles.statValue}>{pendingJustifications}</Text>
            <Text style={styles.statLabel}>Justif. en attente</Text>
          </View>
          <View style={[styles.statTile, shadowCard]}>
            <Text style={styles.statValue}>{myNotifications}</Text>
            <Text style={styles.statLabel}>Notifications</Text>
          </View>
        </View>

        <View style={[styles.infoCard, shadowCard]}>
          <InfoRow icon={GraduationCap} label="Classe" value={student.className} />
          <InfoRow icon={UserIcon} label="Tuteur" value={student.tutorName} />
          <InfoRow icon={Phone} label="Téléphone du tuteur" value={student.tutorPhone} last />
        </View>

        <View style={[styles.menuCard, shadowCard]}>
          <MenuRow icon={Bell} label="Notifications" onPress={() => router.push("/notifications")} />
          <MenuRow
            icon={CalendarDays}
            label="Calendrier académique"
            onPress={() => router.push("/calendrier")}
          />
          <MenuRow
            icon={FileText}
            label="Mes justifications"
            onPress={() => router.push("/(tabs)/justifications")}
            last
          />
        </View>

        <View style={[styles.menuCard, shadowCard]}>
          <MenuRow icon={HelpCircle} label="Aide & support" onPress={() => setModal("aide")} />
          <MenuRow icon={ShieldCheck} label="Confidentialité" onPress={() => setModal("confidentialite")} />
          <MenuRow icon={Info} label="À propos" onPress={() => setModal("apropos")} last />
        </View>

        <Button
          label="Se déconnecter"
          variant="outline"
          tone="danger"
          onPress={logout}
          style={styles.logoutButton}
        />

        <Text style={styles.version}>eduKa Étudiant · v1.0.0</Text>
      </ScrollView>

      <InfoModal visible={modal === "aide"} title="Aide & support" onClose={() => setModal(null)}>
        {HELP_TEXT}
      </InfoModal>
      <InfoModal visible={modal === "confidentialite"} title="Confidentialité" onClose={() => setModal(null)}>
        {PRIVACY_TEXT}
      </InfoModal>
      <InfoModal visible={modal === "apropos"} title="À propos" onClose={() => setModal(null)}>
        {ABOUT_TEXT}
      </InfoModal>
    </SafeAreaView>
  );
}

function InfoRow({
  icon: Icon,
  label,
  value,
  last,
}: {
  icon: typeof GraduationCap;
  label: string;
  value: string;
  last?: boolean;
}) {
  return (
    <View style={[styles.infoRow, !last && styles.rowBorder]}>
      <View style={styles.infoIcon}>
        <Icon size={16} color={colors.accent} />
      </View>
      <View style={styles.infoText}>
        <Text style={styles.infoLabel}>{label}</Text>
        <Text style={styles.infoValue}>{value}</Text>
      </View>
    </View>
  );
}

function MenuRow({
  icon: Icon,
  label,
  onPress,
  last,
}: {
  icon: typeof GraduationCap;
  label: string;
  onPress: () => void;
  last?: boolean;
}) {
  return (
    <Pressable
      style={({ pressed }) => [styles.menuRow, !last && styles.rowBorder, pressed && styles.rowPressed]}
      onPress={onPress}
    >
      <View style={styles.infoIcon}>
        <Icon size={16} color={colors.accent} />
      </View>
      <Text style={styles.menuLabel}>{label}</Text>
      <ChevronRight size={16} color={colors.inkMuted} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.paper },
  container: { padding: 20, paddingBottom: 40 },
  header: {
    fontFamily: fontFamily.displaySemiBold,
    fontSize: fontSize.xl,
    color: colors.ink,
    marginBottom: 20,
  },
  cardWrap: { marginBottom: 12 },
  pickerRow: { gap: 8, marginBottom: 16 },
  pickerOption: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingVertical: 12,
    paddingHorizontal: 14,
    backgroundColor: colors.surface,
  },
  pickerOptionText: { fontFamily: fontFamily.bodyMedium, fontSize: fontSize.sm, color: colors.ink },
  pickerCancel: { alignItems: "center", paddingVertical: 6 },
  pickerCancelText: { fontFamily: fontFamily.bodyMedium, fontSize: fontSize.sm, color: colors.inkMuted },
  statsRow: { flexDirection: "row", gap: 10, marginBottom: 16 },
  statTile: {
    flex: 1,
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    paddingVertical: 14,
    alignItems: "center",
  },
  statValue: { fontFamily: fontFamily.bodyBold, fontSize: fontSize.xl, color: colors.ink },
  statLabel: {
    fontFamily: fontFamily.body,
    fontSize: 11,
    color: colors.inkMuted,
    marginTop: 4,
    textAlign: "center",
  },
  infoCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 16,
    marginBottom: 16,
  },
  infoRow: { flexDirection: "row", alignItems: "center", paddingVertical: 14, gap: 12 },
  rowBorder: { borderBottomWidth: 1, borderBottomColor: colors.line },
  infoIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.accentSoft,
    alignItems: "center",
    justifyContent: "center",
  },
  infoText: { flex: 1 },
  infoLabel: { fontFamily: fontFamily.body, fontSize: fontSize.xs, color: colors.inkMuted },
  infoValue: { fontFamily: fontFamily.bodyMedium, fontSize: fontSize.sm, color: colors.ink, marginTop: 1 },
  menuCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 16,
    marginBottom: 16,
  },
  menuRow: { flexDirection: "row", alignItems: "center", paddingVertical: 14, gap: 12 },
  rowPressed: { backgroundColor: colors.paper },
  pressed: { opacity: 0.92, transform: [{ scale: 0.98 }] },
  menuLabel: { flex: 1, fontFamily: fontFamily.bodyMedium, fontSize: fontSize.sm, color: colors.ink },
  logoutButton: { marginTop: 8 },
  version: {
    textAlign: "center",
    marginTop: 16,
    fontFamily: fontFamily.body,
    fontSize: fontSize.xs,
    color: colors.inkMuted,
  },
});
