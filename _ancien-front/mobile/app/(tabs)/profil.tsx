import { useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import * as ImagePicker from "expo-image-picker";
import { router } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useSession } from "@/lib/session";
import { useJustifications } from "@/lib/justifications";
import { useAvatar } from "@/lib/avatar";
import { attendanceRate, filterByPeriod, useHistory } from "@/lib/history";
import { academicYearLabel, semesterOf } from "@/lib/academic";
import { useNotifications } from "@/lib/notifications";
import { IoniconName } from "@/data/subjects";
import { StudentIDCard } from "@/components/StudentIDCard";
import { InfoModal } from "@/components/InfoModal";
import { ScreenHeader } from "@/components/ScreenHeader";
import { GoBadge } from "@/components/EduIcons";
import { colors } from "@/theme/colors";
import { radius, SCREEN_PADDING, shadowCard } from "@/theme/layout";
import { fontFamily } from "@/theme/typography";

const HELP_TEXT =
  "Pour toute question sur votre emploi du temps, vos absences ou l'utilisation de l'application, contactez le secrétariat de la Scolarité de votre établissement. eduKa Étudiant est un outil de consultation : les décisions (validation d'une absence, changement d'emploi du temps) restent prises par l'administration.";
const PRIVACY_TEXT =
  "eduKa Étudiant n'a pas de serveur : toutes vos informations (session, justifications, photo de profil, présences scannées) restent stockées uniquement sur cet appareil. Rien n'est transmis automatiquement à votre établissement — c'est pourquoi vos scans restent « en attente de sync ».";
const ABOUT_TEXT =
  "eduKa Étudiant — version 1.1.0.\n\nApplication qui donne à chaque étudiant un accès direct à son emploi du temps, à son assiduité par matière, à ses justifications d'absence et à la validation de sa présence par QR code.";

type ModalKey = "aide" | "confidentialite" | "apropos" | "photo" | null;

export default function ProfilScreen() {
  const { student } = useSession();
  const { justifications } = useJustifications(student?.matricule ?? null);
  const { uri: photoUri, save: saveAvatar } = useAvatar(student?.matricule ?? null);
  const { history, now } = useHistory(student);
  const [modal, setModal] = useState<ModalKey>(null);
  const { unreadCount: myNotifications } = useNotifications(student);

  if (!student) return null;

  const sem = semesterOf(now) ?? "S1";
  const semHistory = filterByPeriod(history, sem, now);
  const rate = attendanceRate(semHistory);
  const pending = justifications.filter((j) => j.status === "en_attente").length;

  const pick = async (source: "camera" | "gallery") => {
    const perm =
      source === "camera"
        ? await ImagePicker.requestCameraPermissionsAsync()
        : await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) return;
    const options = { allowsEditing: true, aspect: [1, 1] as [number, number], quality: 0.8 };
    const result =
      source === "camera"
        ? await ImagePicker.launchCameraAsync(options)
        : await ImagePicker.launchImageLibraryAsync({ ...options, mediaTypes: ["images"] });
    if (!result.canceled && result.assets[0]?.uri) saveAvatar(result.assets[0].uri);
    setModal(null);
  };

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <ScrollView contentContainerStyle={styles.container} showsVerticalScrollIndicator={false}>
        <ScreenHeader title="Profil" />

        <StudentIDCard
          student={student}
          photoUri={photoUri}
          academicYear={academicYearLabel(now)}
          onEditPhoto={() => setModal("photo")}
        />

        <View style={styles.stats}>
          <Stat value={rate === null ? "—" : `${rate}%`} label={`Assiduité ${sem}`} icon="stats-chart" tone={colors.primary} />
          <Stat value={String(semHistory.length)} label="Séances suivies" icon="school-outline" tone={colors.success} />
          <Stat value={String(pending)} label="En attente" icon="hourglass-outline" tone={colors.warning} />
        </View>

        <Text style={styles.groupTitle}>Informations</Text>
        <View style={[styles.card, shadowCard]}>
          <InfoRow icon="school-outline" label="Classe" value={student.className} />
          <InfoRow icon="id-card-outline" label="Matricule" value={student.matricule} />
          <InfoRow icon="people-outline" label="Tuteur" value={student.tutorName} />
          <InfoRow icon="call-outline" label="Téléphone du tuteur" value={student.tutorPhone} last />
        </View>

        <Text style={styles.groupTitle}>Mon espace</Text>
        <View style={[styles.card, shadowCard]}>
          <MenuRow icon="checkbox-outline" label="Mes présences" onPress={() => router.push("/(tabs)/presences")} />
          <MenuRow
            icon="document-text-outline"
            label="Mes justifications"
            badge={pending > 0 ? String(pending) : undefined}
            onPress={() => router.push("/justifications")}
          />
          <MenuRow
            icon="notifications-outline"
            label="Notifications"
            badge={myNotifications > 0 ? String(myNotifications) : undefined}
            onPress={() => router.push("/notifications")}
          />
          <MenuRow icon="calendar-number-outline" label="Calendrier académique" onPress={() => router.push("/calendrier")} last />
        </View>

        <Text style={styles.groupTitle}>Assistance</Text>
        <View style={[styles.card, shadowCard]}>
          <MenuRow icon="help-circle-outline" label="Aide & support" onPress={() => setModal("aide")} />
          <MenuRow icon="shield-checkmark-outline" label="Confidentialité" onPress={() => setModal("confidentialite")} />
          <MenuRow icon="information-circle-outline" label="À propos" onPress={() => setModal("apropos")} last />
        </View>

        <Text style={styles.version}>eduKa Étudiant · v1.1.0</Text>
      </ScrollView>

      <InfoModal visible={modal === "photo"} title="Photo de profil" onClose={() => setModal(null)}>
        <View style={styles.pickList}>
          <MenuRow icon="camera-outline" label="Prendre une photo" onPress={() => pick("camera")} />
          <MenuRow icon="images-outline" label="Choisir dans la galerie" onPress={() => pick("gallery")} last />
        </View>
      </InfoModal>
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

function Stat({ value, label, icon, tone }: { value: string; label: string; icon: IoniconName; tone: string }) {
  return (
    <View style={[styles.stat, shadowCard]}>
      <Ionicons name={icon} size={18} color={tone} />
      <Text style={styles.statValue}>{value}</Text>
      <Text style={styles.statLabel} numberOfLines={1}>
        {label}
      </Text>
    </View>
  );
}

function InfoRow({ icon, label, value, last }: { icon: IoniconName; label: string; value: string; last?: boolean }) {
  return (
    <View style={[styles.row, !last && styles.rowBorder]}>
      <View style={styles.rowIcon}>
        <Ionicons name={icon} size={19} color={colors.primary} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={styles.infoLabel}>{label}</Text>
        <Text style={styles.infoValue}>{value}</Text>
      </View>
    </View>
  );
}

function MenuRow({
  icon,
  label,
  onPress,
  badge,
  last,
}: {
  icon: IoniconName;
  label: string;
  onPress: () => void;
  badge?: string;
  last?: boolean;
}) {
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.row, !last && styles.rowBorder, pressed && { opacity: 0.6 }]}
    >
      <View style={styles.rowIcon}>
        <Ionicons name={icon} size={19} color={colors.primary} />
      </View>
      <Text style={styles.menuLabel}>{label}</Text>
      {badge && (
        <View style={styles.badge}>
          <Text style={styles.badgeText}>{badge}</Text>
        </View>
      )}
      <GoBadge />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.paper },
  container: { paddingHorizontal: SCREEN_PADDING, paddingTop: 12, paddingBottom: 72 },
  stats: { flexDirection: "row", gap: 10, marginTop: 20 },
  stat: { flex: 1, backgroundColor: colors.surface, borderRadius: radius.lg, padding: 12, gap: 4 },
  statValue: { fontFamily: fontFamily.bodyBold, fontSize: 20, color: colors.ink, marginTop: 2 },
  statLabel: { fontFamily: fontFamily.body, fontSize: 11.5, color: colors.inkMuted },
  groupTitle: {
    fontFamily: fontFamily.bodySemiBold,
    fontSize: 13,
    color: colors.inkMuted,
    textTransform: "uppercase",
    letterSpacing: 0.6,
    marginTop: 24,
    marginBottom: 10,
    marginLeft: 4,
  },
  card: { backgroundColor: colors.surface, borderRadius: radius.xl, paddingHorizontal: 16 },
  row: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 13 },
  rowBorder: { borderBottomWidth: 1, borderBottomColor: colors.line },
  rowIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: colors.primarySoft,
    alignItems: "center",
    justifyContent: "center",
  },
  infoLabel: { fontFamily: fontFamily.body, fontSize: 12.5, color: colors.inkMuted },
  infoValue: { fontFamily: fontFamily.bodyMedium, fontSize: 15, color: colors.ink, marginTop: 1 },
  menuLabel: { flex: 1, fontFamily: fontFamily.bodyMedium, fontSize: 15, color: colors.ink },
  badge: { backgroundColor: colors.danger, borderRadius: radius.full, minWidth: 22, paddingHorizontal: 6, paddingVertical: 2, alignItems: "center" },
  badgeText: { fontFamily: fontFamily.bodyBold, fontSize: 11.5, color: colors.white },
  version: { textAlign: "center", marginTop: 26, fontFamily: fontFamily.body, fontSize: 12, color: colors.inkMuted },
  pickList: { marginTop: 4 },
});
