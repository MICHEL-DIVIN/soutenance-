import { ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Redirect } from "expo-router";
import { Flag, PartyPopper } from "lucide-react-native";
import { useSession } from "@/lib/session";
import { academicYear, calendarEvents, upcomingMilestones, CalendarEvent } from "@/data/calendar";
import { ScreenHeader } from "@/components/ScreenHeader";
import { colors } from "@/theme/colors";
import { radius, shadowCard } from "@/theme/layout";
import { fontFamily, fontSize } from "@/theme/typography";

const EVENT_LABEL: Record<CalendarEvent["type"], string> = {
  ferie: "Jour férié",
  evenement: "Événement",
};
const EVENT_TONE: Record<CalendarEvent["type"], { fg: string; bg: string }> = {
  ferie: { fg: colors.danger, bg: colors.dangerSoft },
  evenement: { fg: colors.accent, bg: colors.accentSoft },
};

function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" });
}

export default function CalendrierScreen() {
  const { student, hydrated } = useSession();
  if (!hydrated) return null;
  if (!student) return <Redirect href="/(auth)/connexion" />;

  const events = [...calendarEvents].sort((a, b) => a.date.localeCompare(b.date));

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <ScrollView contentContainerStyle={styles.container}>
        <ScreenHeader title="Calendrier académique" subtitle={`Année ${academicYear.current}`} />

        <View style={styles.semesterRow}>
          <View style={[styles.semesterCard, shadowCard]}>
            <Text style={styles.semesterLabel}>Semestre 1</Text>
            <Text style={styles.semesterDates}>
              {formatDate(academicYear.semester1.start)} → {formatDate(academicYear.semester1.end)}
            </Text>
          </View>
          <View style={[styles.semesterCard, shadowCard]}>
            <Text style={styles.semesterLabel}>Semestre 2</Text>
            <Text style={styles.semesterDates}>
              {formatDate(academicYear.semester2.start)} → {formatDate(academicYear.semester2.end)}
            </Text>
          </View>
        </View>

        {upcomingMilestones.length > 0 && (
          <>
            <Text style={styles.sectionTitle}>Prochaines échéances</Text>
            {upcomingMilestones.map((m) => (
              <View key={m.title} style={[styles.milestoneCard, shadowCard]}>
                <Flag size={16} color={colors.accent} />
                <View style={styles.milestoneBody}>
                  <Text style={styles.milestoneTitle}>{m.title}</Text>
                  <Text style={styles.milestoneDetail}>{m.detail}</Text>
                  {"note" in m && m.note && <Text style={styles.milestoneNote}>{m.note}</Text>}
                </View>
              </View>
            ))}
          </>
        )}

        <Text style={styles.sectionTitle}>Événements de l&apos;année</Text>
        {events.map((e) => {
          const tone = EVENT_TONE[e.type];
          return (
            <View key={e.id} style={[styles.eventCard, shadowCard]}>
              <View style={[styles.eventIcon, { backgroundColor: tone.bg }]}>
                <PartyPopper size={16} color={tone.fg} />
              </View>
              <View style={styles.eventBody}>
                <Text style={styles.eventLabel}>{e.label}</Text>
                <Text style={styles.eventDate}>{formatDate(e.date)}</Text>
              </View>
              <View style={[styles.badge, { backgroundColor: tone.bg }]}>
                <Text style={[styles.badgeText, { color: tone.fg }]}>{EVENT_LABEL[e.type]}</Text>
              </View>
            </View>
          );
        })}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.paper },
  container: { padding: 20, paddingBottom: 40 },
  semesterRow: { flexDirection: "row", gap: 12, marginBottom: 24 },
  semesterCard: {
    flex: 1,
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 14,
  },
  semesterLabel: { fontFamily: fontFamily.bodySemiBold, fontSize: fontSize.sm, color: colors.ink },
  semesterDates: { fontFamily: fontFamily.body, fontSize: fontSize.xs, color: colors.inkMuted, marginTop: 4 },
  sectionTitle: {
    fontFamily: fontFamily.bodySemiBold,
    fontSize: fontSize.sm,
    color: colors.ink,
    marginBottom: 10,
  },
  milestoneCard: {
    flexDirection: "row",
    gap: 12,
    backgroundColor: colors.accentSoft,
    borderRadius: radius.md,
    padding: 14,
    marginBottom: 8,
  },
  milestoneBody: { flex: 1 },
  milestoneTitle: { fontFamily: fontFamily.bodySemiBold, fontSize: fontSize.sm, color: colors.ink },
  milestoneDetail: { fontFamily: fontFamily.body, fontSize: fontSize.xs, color: colors.inkMuted, marginTop: 1 },
  milestoneNote: { fontFamily: fontFamily.body, fontSize: fontSize.xs, color: colors.accent, marginTop: 4 },
  eventCard: {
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
  eventIcon: { width: 36, height: 36, borderRadius: 18, alignItems: "center", justifyContent: "center" },
  eventBody: { flex: 1 },
  eventLabel: { fontFamily: fontFamily.bodySemiBold, fontSize: fontSize.sm, color: colors.ink },
  eventDate: { fontFamily: fontFamily.body, fontSize: fontSize.xs, color: colors.inkMuted, marginTop: 1 },
  badge: { borderRadius: radius.sm, paddingHorizontal: 8, paddingVertical: 4 },
  badgeText: { fontFamily: fontFamily.bodyBold, fontSize: 10 },
});
