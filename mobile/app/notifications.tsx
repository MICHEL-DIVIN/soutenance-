import { ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Redirect } from "expo-router";
import { MessageSquare } from "lucide-react-native";
import { useSession } from "@/lib/session";
import { notifications, NotificationStatus } from "@/data/notifications";
import { ScreenHeader } from "@/components/ScreenHeader";
import { colors } from "@/theme/colors";
import { radius, shadowCard } from "@/theme/layout";
import { fontFamily, fontSize } from "@/theme/typography";

const STATUS_LABEL: Record<NotificationStatus, string> = {
  delivre: "Délivré",
  echoue: "Échec d'envoi",
  "en-attente": "En attente",
};

const STATUS_TONE: Record<NotificationStatus, { fg: string; bg: string }> = {
  delivre: { fg: colors.success, bg: colors.successSoft },
  echoue: { fg: colors.danger, bg: colors.dangerSoft },
  "en-attente": { fg: colors.warning, bg: colors.warningSoft },
};

export default function NotificationsScreen() {
  const { student, hydrated } = useSession();
  if (!hydrated) return null;
  if (!student) return <Redirect href="/(auth)/connexion" />;

  const mine = notifications.filter((n) => n.matricule === student.matricule);

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <ScrollView contentContainerStyle={styles.container}>
        <ScreenHeader title="Notifications" subtitle="Messages envoyés à votre sujet." />

        {mine.length === 0 ? (
          <View style={styles.emptyCard}>
            <Text style={styles.emptyText}>Aucun message pour le moment.</Text>
          </View>
        ) : (
          mine.map((n, i) => {
            const tone = STATUS_TONE[n.status];
            return (
              <View key={i} style={[styles.card, shadowCard]}>
                <View style={styles.icon}>
                  <MessageSquare size={16} color={colors.accent} />
                </View>
                <View style={styles.body}>
                  <Text style={styles.type}>{n.type}</Text>
                  <Text style={styles.meta}>{n.dateTime}</Text>
                </View>
                <View style={[styles.badge, { backgroundColor: tone.bg }]}>
                  <Text style={[styles.badgeText, { color: tone.fg }]}>{STATUS_LABEL[n.status]}</Text>
                </View>
              </View>
            );
          })
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.paper },
  container: { padding: 20, paddingBottom: 40 },
  emptyCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    padding: 20,
    borderWidth: 1,
    borderColor: colors.border,
  },
  emptyText: { fontFamily: fontFamily.body, fontSize: fontSize.sm, color: colors.inkMuted },
  card: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    padding: 14,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: colors.border,
  },
  icon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.accentSoft,
    alignItems: "center",
    justifyContent: "center",
  },
  body: { flex: 1 },
  type: { fontFamily: fontFamily.bodySemiBold, fontSize: fontSize.sm, color: colors.ink },
  meta: { fontFamily: fontFamily.body, fontSize: fontSize.xs, color: colors.inkMuted, marginTop: 1 },
  badge: { borderRadius: radius.sm, paddingHorizontal: 8, paddingVertical: 4 },
  badgeText: { fontFamily: fontFamily.bodyBold, fontSize: 10 },
});
