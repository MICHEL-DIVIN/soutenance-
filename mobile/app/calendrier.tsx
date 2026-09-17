import { ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { useSession } from "@/lib/session";
import { useNow } from "@/lib/history";
import { academicYearLabel, formatLongDate, semesterRange, startOfDay } from "@/lib/academic";
import { calendarEventsFor, CalendarEventType } from "@/data/calendar";
import { ScreenHeader } from "@/components/ScreenHeader";
import { colors } from "@/theme/colors";
import { radius, SCREEN_PADDING, shadowCard } from "@/theme/layout";
import { fontFamily } from "@/theme/typography";

const TYPE: Record<CalendarEventType, { label: string; icon: "flag-outline" | "sunny-outline" | "airplane-outline"; fg: string; bg: string }> = {
  ferie: { label: "Jour férié", icon: "sunny-outline", fg: colors.dangerInk, bg: colors.dangerSoft },
  evenement: { label: "Événement", icon: "flag-outline", fg: colors.primaryDark, bg: colors.primarySoftStrong },
  vacances: { label: "Vacances", icon: "airplane-outline", fg: colors.successInk, bg: colors.successSoft },
};

const MONTHS = ["JANV", "FÉVR", "MARS", "AVR", "MAI", "JUIN", "JUIL", "AOÛT", "SEPT", "OCT", "NOV", "DÉC"];

export default function CalendrierScreen() {
  const { hydrated } = useSession();
  const now = useNow(60000);
  if (!hydrated) return null;

  const events = calendarEventsFor(now);
  const today = startOfDay(now);
  const upcoming = events.filter((e) => e.date >= today);
  const past = events.filter((e) => e.date < today);

  const semesters = (["S1", "S2"] as const).map((s) => {
    const r = semesterRange(s, now);
    const total = r.end.getTime() - r.start.getTime();
    const progress = Math.min(1, Math.max(0, (now.getTime() - r.start.getTime()) / total));
    return { s, r, progress };
  });

  const renderEvent = (e: (typeof events)[number], dim = false) => {
    const t = TYPE[e.type];
    return (
      <View key={e.id} style={[styles.event, shadowCard, dim && { opacity: 0.55 }]}>
        <View style={[styles.dateBox, { backgroundColor: t.bg }]}>
          <Text style={[styles.dateDay, { color: t.fg }]}>{e.date.getDate()}</Text>
          <Text style={[styles.dateMonth, { color: t.fg }]}>{MONTHS[e.date.getMonth()]}</Text>
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.eventLabel}>{e.label}</Text>
          <Text style={styles.eventDate}>{formatLongDate(e.date)}</Text>
          {e.note && <Text style={styles.eventNote}>{e.note}</Text>}
        </View>
        <Ionicons name={t.icon} size={20} color={t.fg} />
      </View>
    );
  };

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <ScrollView contentContainerStyle={styles.container}>
        <ScreenHeader back title="Calendrier" subtitle={`Année académique ${academicYearLabel(now)}`} />

        <View style={styles.semRow}>
          {semesters.map(({ s, r, progress }) => (
            <View key={s} style={[styles.semCard, shadowCard]}>
              <Text style={styles.semLabel}>Semestre {s.slice(1)}</Text>
              <Text style={styles.semDates}>
                {r.start.toLocaleDateString("fr-FR", { day: "numeric", month: "short" })} →{" "}
                {r.end.toLocaleDateString("fr-FR", { day: "numeric", month: "short" })}
              </Text>
              <View style={styles.track}>
                <View style={[styles.fill, { width: `${progress * 100}%` }]} />
              </View>
              <Text style={styles.semProgress}>{Math.round(progress * 100)}% écoulé</Text>
            </View>
          ))}
        </View>

        <Text style={styles.sectionTitle}>À venir</Text>
        {upcoming.length === 0 ? <Text style={styles.none}>Plus d&apos;événement cette année.</Text> : upcoming.map((e) => renderEvent(e))}

        {past.length > 0 && (
          <>
            <Text style={styles.sectionTitle}>Passés</Text>
            {past.map((e) => renderEvent(e, true))}
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.paper },
  container: { paddingHorizontal: SCREEN_PADDING, paddingTop: 12, paddingBottom: 40 },
  semRow: { flexDirection: "row", gap: 12 },
  semCard: { flex: 1, backgroundColor: colors.surface, borderRadius: radius.lg, padding: 14 },
  semLabel: { fontFamily: fontFamily.bodyBold, fontSize: 15, color: colors.ink },
  semDates: { fontFamily: fontFamily.body, fontSize: 12.5, color: colors.inkSecondary, marginTop: 3 },
  track: { height: 6, borderRadius: 3, backgroundColor: colors.surfaceMuted, marginTop: 12, overflow: "hidden" },
  fill: { height: "100%", backgroundColor: colors.primary, borderRadius: 3 },
  semProgress: { fontFamily: fontFamily.bodyMedium, fontSize: 11.5, color: colors.inkMuted, marginTop: 6 },
  sectionTitle: { fontFamily: fontFamily.bodyBold, fontSize: 20, color: colors.ink, marginTop: 24, marginBottom: 12 },
  none: { fontFamily: fontFamily.body, fontSize: 13, color: colors.inkMuted },
  event: { flexDirection: "row", alignItems: "center", gap: 14, backgroundColor: colors.surface, borderRadius: radius.lg, padding: 12, marginBottom: 10 },
  dateBox: { width: 54, height: 58, borderRadius: 14, alignItems: "center", justifyContent: "center" },
  dateDay: { fontFamily: fontFamily.bodyBold, fontSize: 20 },
  dateMonth: { fontFamily: fontFamily.bodySemiBold, fontSize: 10.5, letterSpacing: 0.5 },
  eventLabel: { fontFamily: fontFamily.bodySemiBold, fontSize: 15, color: colors.ink },
  eventDate: { fontFamily: fontFamily.body, fontSize: 12.5, color: colors.inkMuted, marginTop: 2 },
  eventNote: { fontFamily: fontFamily.bodyMedium, fontSize: 12, color: colors.primary, marginTop: 4 },
});
