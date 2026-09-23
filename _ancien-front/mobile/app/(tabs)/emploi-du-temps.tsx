import { useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useSession } from "@/lib/session";
import { makeOccurrence, useHistory } from "@/lib/history";
import { addDays, formatShortDate, isoDate, monthLabel, semesterOf, startOfDay, startOfWeek, templateDay } from "@/lib/academic";
import { ScreenHeader } from "@/components/ScreenHeader";
import { StatusPill } from "@/components/StatusPill";
import { EmptyState } from "@/components/EmptyState";
import { EduArrow } from "@/components/EduIcons";
import { dayShortLabels, formatMinutes, sessionsForClass, slots } from "@/data/timetable";
import { colors, tints } from "@/theme/colors";
import { radius, SCREEN_PADDING, shadowCard, shadowSoft } from "@/theme/layout";
import { fontFamily } from "@/theme/typography";

const TYPE_TONE = {
  CM: { bg: colors.primarySoftStrong, fg: colors.primaryDark },
  TD: { bg: colors.violetSoft, fg: "#6D28D9" },
  TP: { bg: colors.successSoft, fg: colors.successInk },
} as const;

/** Lundi de la semaine à afficher : le week-end, on montre la semaine suivante. */
function initialWeek(now: Date) {
  return templateDay(now) === null ? addDays(startOfWeek(now), 7) : startOfWeek(now);
}

export default function EmploiDuTempsScreen() {
  const { student } = useSession();
  const { history, now, records } = useHistory(student);
  const [weekStart, setWeekStart] = useState(() => initialWeek(new Date()));
  const [dayIndex, setDayIndex] = useState(() => templateDay(new Date()) ?? 0);

  if (!student) return null;

  const mySessions = sessionsForClass(student.className);
  const days = [0, 1, 2, 3, 4].map((i) => addDays(weekStart, i));
  const selectedDate = days[dayIndex];
  const sem = semesterOf(selectedDate);
  const daySessions = mySessions.filter((s) => s.day === dayIndex && s.semester === sem);
  const weekCount = sem ? mySessions.filter((s) => s.semester === sem).length : 0;
  const isCurrentWeek = isoDate(weekStart) === isoDate(startOfWeek(now));

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <ScrollView contentContainerStyle={styles.container} showsVerticalScrollIndicator={false}>
        <ScreenHeader
          title="Emploi du temps"
          subtitle={`${student.className} · ${sem ?? "Vacances"} · ${weekCount} séances / semaine`}
        />

        <View style={[styles.weekCard, shadowCard]}>
          <View style={styles.weekNav}>
            <Pressable onPress={() => setWeekStart(addDays(weekStart, -7))} hitSlop={8} style={styles.navBtn} accessibilityLabel="Semaine précédente">
              <EduArrow direction="left" size={18} color={colors.ink} />
            </Pressable>
            <Pressable
              onPress={() => {
                setWeekStart(initialWeek(now));
                setDayIndex(templateDay(now) ?? 0);
              }}
            >
              <Text style={styles.weekLabel}>
                {formatShortDate(days[0])} – {formatShortDate(days[4])}
              </Text>
              <Text style={styles.weekSub}>{isCurrentWeek ? "Cette semaine" : monthLabel(days[0])}</Text>
            </Pressable>
            <Pressable onPress={() => setWeekStart(addDays(weekStart, 7))} hitSlop={8} style={styles.navBtn} accessibilityLabel="Semaine suivante">
              <EduArrow size={18} color={colors.ink} />
            </Pressable>
          </View>

          <View style={styles.days}>
            {days.map((d, i) => {
              const active = i === dayIndex;
              const isToday = isoDate(d) === isoDate(now);
              const count = mySessions.filter((s) => s.day === i && s.semester === semesterOf(d)).length;
              return (
                <Pressable
                  key={i}
                  onPress={() => setDayIndex(i)}
                  style={({ pressed }) => [styles.day, active && styles.dayActive, pressed && { opacity: 0.85 }]}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                >
                  <Text style={[styles.dayName, active && styles.dayTextActive]}>{dayShortLabels[i]}</Text>
                  <Text style={[styles.dayNum, active && styles.dayTextActive]}>{d.getDate()}</Text>
                  <View style={styles.dotRow}>
                    {Array.from({ length: Math.min(count, 3) }).map((_, k) => (
                      <View key={k} style={[styles.dayDot, active ? { backgroundColor: colors.white } : isToday && { backgroundColor: colors.primary }]} />
                    ))}
                  </View>
                </Pressable>
              );
            })}
          </View>
        </View>

        {daySessions.length === 0 ? (
          <View style={styles.empty}>
            <EmptyState
              icon="cafe-outline"
              title="Journée libre"
              text={sem ? "Aucune séance prévue ce jour-là." : "Période de vacances : pas de cours."}
            />
          </View>
        ) : (
          <View style={styles.timeline}>
            {slots.map((slot, slotIndex) => {
              const session = daySessions.find((s) => s.slot === slotIndex);
              const last = slotIndex === slots.length - 1;
              if (!session) {
                return (
                  <View key={slotIndex} style={styles.row}>
                    <TimeCol label={formatMinutes(slot.start)} last={last} />
                    <View style={styles.free}>
                      <Text style={styles.freeText}>Libre</Text>
                    </View>
                  </View>
                );
              }
              const occ = makeOccurrence(session, selectedDate);
              const ongoing = occ.start <= now && now < occ.end;
              const entry = history.find((h) => h.key === occ.key);
              const scanned = records.some((r) => r.sessionId === session.id && r.date === isoDate(selectedDate));
              const tint = tints[occ.subject.tint];
              const type = TYPE_TONE[session.type];
              return (
                <View key={slotIndex} style={styles.row}>
                  <TimeCol label={formatMinutes(slot.start)} last={last} active={ongoing} />
                  <View style={[styles.card, shadowCard, ongoing && styles.cardOngoing]}>
                    <View style={styles.cardTop}>
                      <View style={[styles.subjectIcon, { backgroundColor: tint.bg }]}>
                        <Ionicons name={occ.subject.icon} size={20} color={tint.fg} />
                      </View>
                      <View style={[styles.typeBadge, { backgroundColor: type.bg }]}>
                        <Text style={[styles.typeText, { color: type.fg }]}>{session.type}</Text>
                      </View>
                      <View style={{ flex: 1 }} />
                      {ongoing && !entry ? (
                        <View style={styles.livePill}>
                          <View style={styles.liveDot} />
                          <Text style={styles.liveText}>En cours</Text>
                        </View>
                      ) : entry ? (
                        <StatusPill status={entry.status} />
                      ) : null}
                    </View>
                    <Text style={styles.cardTitle}>{session.title}</Text>
                    <View style={styles.metaRow}>
                      <Meta icon="time-outline" text={`${formatMinutes(slot.start)} - ${formatMinutes(slot.end)}`} />
                      <Meta icon="location-outline" text={session.room} />
                    </View>
                    <Meta icon="person-outline" text={session.teacher} />
                    {ongoing && !scanned && (
                      <Pressable
                        onPress={() => router.push("/(tabs)/scanner")}
                        style={({ pressed }) => [styles.scanBtn, pressed && { opacity: 0.9 }]}
                      >
                        <Ionicons name="qr-code-outline" size={17} color={colors.white} />
                        <Text style={styles.scanText}>Scanner mon code</Text>
                      </Pressable>
                    )}
                  </View>
                </View>
              );
            })}
          </View>
        )}

        {startOfDay(selectedDate) < startOfDay(now) && daySessions.length > 0 && (
          <Text style={styles.hint}>Statuts de présence enregistrés par la Scolarité pour ce jour.</Text>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

function TimeCol({ label, last, active }: { label: string; last: boolean; active?: boolean }) {
  return (
    <View style={styles.timeCol}>
      <Text style={[styles.time, active && { color: colors.primary, fontFamily: fontFamily.bodyBold }]}>{label}</Text>
      <View style={[styles.node, active && styles.nodeActive]} />
      {!last && <View style={styles.connector} />}
    </View>
  );
}

function Meta({ icon, text }: { icon: "time-outline" | "location-outline" | "person-outline"; text: string }) {
  return (
    <View style={styles.meta}>
      <Ionicons name={icon} size={14} color={colors.inkMuted} />
      <Text style={styles.metaText}>{text}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.paper },
  container: { paddingHorizontal: SCREEN_PADDING, paddingTop: 12, paddingBottom: 72 },
  weekCard: { backgroundColor: colors.surface, borderRadius: radius.xl, padding: 14 },
  weekNav: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 12 },
  navBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: colors.surfaceMuted,
    alignItems: "center",
    justifyContent: "center",
  },
  weekLabel: { fontFamily: fontFamily.bodyBold, fontSize: 16, color: colors.ink, textAlign: "center" },
  weekSub: { fontFamily: fontFamily.body, fontSize: 12.5, color: colors.inkMuted, textAlign: "center", marginTop: 1 },
  days: { flexDirection: "row", gap: 8 },
  day: { flex: 1, alignItems: "center", paddingVertical: 10, borderRadius: radius.lg, backgroundColor: colors.surfaceMuted },
  dayActive: { backgroundColor: colors.primary, ...shadowSoft },
  dayName: { fontFamily: fontFamily.bodyMedium, fontSize: 12.5, color: colors.inkSecondary },
  dayNum: { fontFamily: fontFamily.bodyBold, fontSize: 19, color: colors.ink, marginTop: 2 },
  dayTextActive: { color: colors.white },
  dotRow: { flexDirection: "row", gap: 3, height: 6, marginTop: 4 },
  dayDot: { width: 5, height: 5, borderRadius: 3, backgroundColor: colors.inkMuted },
  empty: { marginTop: 20 },
  timeline: { marginTop: 20 },
  row: { flexDirection: "row" },
  timeCol: { width: 58, alignItems: "center" },
  time: { fontFamily: fontFamily.bodyMedium, fontSize: 12.5, color: colors.inkSecondary, marginBottom: 6 },
  node: { width: 12, height: 12, borderRadius: 6, backgroundColor: colors.border, borderWidth: 2, borderColor: colors.paper },
  nodeActive: { backgroundColor: colors.primary, borderColor: colors.primarySoftStrong },
  connector: { width: 2, flex: 1, backgroundColor: colors.border, marginTop: 2 },
  free: { flex: 1, justifyContent: "flex-start", paddingTop: 2, paddingBottom: 26 },
  freeText: { fontFamily: fontFamily.body, fontSize: 13, color: colors.inkMuted },
  card: { flex: 1, backgroundColor: colors.surface, borderRadius: radius.lg, padding: 14, marginBottom: 16, gap: 6 },
  cardOngoing: { borderWidth: 2, borderColor: colors.primary },
  cardTop: { flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 2 },
  subjectIcon: { width: 38, height: 38, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  typeBadge: { borderRadius: radius.full, paddingHorizontal: 9, paddingVertical: 3 },
  typeText: { fontFamily: fontFamily.bodyBold, fontSize: 11.5 },
  livePill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    backgroundColor: colors.primarySoft,
    borderRadius: radius.full,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  liveDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: colors.primary },
  liveText: { fontFamily: fontFamily.bodySemiBold, fontSize: 12.5, color: colors.primary },
  cardTitle: { fontFamily: fontFamily.bodySemiBold, fontSize: 16, color: colors.ink },
  metaRow: { flexDirection: "row", gap: 14, flexWrap: "wrap" },
  meta: { flexDirection: "row", alignItems: "center", gap: 5 },
  metaText: { fontFamily: fontFamily.body, fontSize: 13, color: colors.inkSecondary },
  scanBtn: {
    marginTop: 6,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    backgroundColor: colors.primary,
    borderRadius: radius.md,
    paddingVertical: 11,
  },
  scanText: { fontFamily: fontFamily.bodySemiBold, fontSize: 14, color: colors.white },
  hint: { fontFamily: fontFamily.body, fontSize: 12, color: colors.inkMuted, textAlign: "center", marginTop: 4 },
});
