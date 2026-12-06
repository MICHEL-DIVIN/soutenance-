import { useEffect, useMemo, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router, useLocalSearchParams } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useSession } from "@/lib/session";
import {
  attendanceRate,
  countByStatus,
  filterByPeriod,
  HistoryEntry,
  Period,
  PERIOD_LABELS,
  useHistory,
} from "@/lib/history";
import { formatLongDate, relativeDayLabel, semesterOf, weekdayLong } from "@/lib/academic";
import { ScreenHeader } from "@/components/ScreenHeader";
import { Chips } from "@/components/Chips";
import { AttendanceCard } from "@/components/AttendanceRow";
import { EmptyState } from "@/components/EmptyState";
import { rateTone } from "@/components/SubjectGrid";
import { STATUS_TONE } from "@/components/StatusPill";
import { sessionsForClass, slotLabel } from "@/data/timetable";
import { subjectByCode } from "@/data/subjects";
import { colors, tints } from "@/theme/colors";
import { cardRaised, radius, SCREEN_PADDING, shadowSoft } from "@/theme/layout";
import { fontFamily } from "@/theme/typography";

const PERIODS: Period[] = ["today", "week", "month", "S1", "S2"];

export default function PresencesScreen() {
  const { student } = useSession();
  const params = useLocalSearchParams<{ matiere?: string }>();
  const { history, now, records } = useHistory(student);
  const [period, setPeriod] = useState<Period>(() => semesterOf(new Date()) ?? "S1");
  const [subject, setSubject] = useState<string>(params.matiere ?? "all");

  // Arrivée depuis une tuile "Mes matières" de l'accueil.
  useEffect(() => {
    if (params.matiere) setSubject(params.matiere);
  }, [params.matiere]);

  const classSubjects = useMemo(() => {
    if (!student) return [];
    return [...new Set(sessionsForClass(student.className).map((s) => s.subject))].map(subjectByCode);
  }, [student]);

  if (!student) return null;

  const inPeriod = filterByPeriod(history, period, now);
  const filtered = subject === "all" ? inPeriod : inPeriod.filter((e) => e.subject.code === subject);
  const rate = attendanceRate(filtered);
  const counts = countByStatus(filtered);
  const tone = rateTone(rate);

  const groups: { label: string; entries: HistoryEntry[] }[] = [];
  filtered.forEach((e) => {
    const rel = relativeDayLabel(e.date, now);
    const label = rel === "Aujourd'hui" || rel === "Hier" ? `${rel} · ${weekdayLong(e.date)}` : formatLongDate(e.date);
    const last = groups[groups.length - 1];
    if (last && last.label === label) last.entries.push(e);
    else groups.push({ label, entries: [e] });
  });

  const justify = (e: HistoryEntry) =>
    router.push({
      pathname: "/justifications",
      params: {
        occurrence: e.key,
        label: `${formatLongDate(e.date)} · ${slotLabel(e.session.slot)} - ${e.subject.name}`,
      },
    });

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <ScrollView contentContainerStyle={styles.container} showsVerticalScrollIndicator={false}>
        <ScreenHeader
          title="Présences"
          subtitle={`${student.className} · ${PERIOD_LABELS[period]}`}
          right={
            <Pressable
              onPress={() => router.push("/justifications")}
              style={({ pressed }) => [styles.headerBtn, shadowSoft, pressed && { opacity: 0.85 }]}
              accessibilityLabel="Mes justifications"
            >
              <Ionicons name="document-text-outline" size={22} color={colors.primary} />
            </Pressable>
          }
        />

        <Chips
          options={PERIODS.map((p) => ({ value: p, label: PERIOD_LABELS[p] }))}
          selected={period}
          onSelect={setPeriod}
        />

        <View style={[styles.summary, cardRaised]}>
          <View style={styles.summaryTop}>
            <View>
              <Text style={styles.summaryLabel}>Taux d&apos;assiduité</Text>
              <Text style={styles.summaryValue}>{rate === null ? "-" : `${rate}%`}</Text>
              <Text style={styles.summaryHint}>
                {filtered.length} séance{filtered.length > 1 ? "s" : ""} sur la période
              </Text>
            </View>
            <View style={[styles.summaryBadge, { backgroundColor: tone.bg }]}>
              <Text style={[styles.summaryBadgeText, { color: tone.fg }]}>
                {rate === null ? "Aucune séance" : rate >= 95 ? "Excellent" : rate >= 80 ? "Bon" : "À surveiller"}
              </Text>
            </View>
          </View>
          {/* Répartition réelle des séances, dans les couleurs des statuts. */}
          <View style={styles.progressTrack}>
            {(
              [
                [counts.present + counts.sync, STATUS_TONE.present.dot],
                [counts.absent, STATUS_TONE.absent.dot],
                [counts.justifie, STATUS_TONE.justifie.dot],
              ] as const
            )
              .filter(([n]) => n > 0)
              .map(([n, color]) => (
                <View key={color} style={{ flex: n, backgroundColor: color }} />
              ))}
          </View>
          <View style={styles.stats}>
            <Stat value={counts.present + counts.sync} label="Présences" color={STATUS_TONE.present.dot} />
            <View style={styles.statDivider} />
            <Stat value={counts.absent} label="Absences" color={STATUS_TONE.absent.dot} />
            <View style={styles.statDivider} />
            <Stat value={counts.justifie} label="Justifiées" color={STATUS_TONE.justifie.dot} />
          </View>
        </View>

        {records.length > 0 && (
          <View style={styles.syncCard}>
            <View style={styles.syncIcon}>
              <Ionicons name="sync" size={18} color={colors.white} />
            </View>
            <Text style={styles.syncText}>
              <Text style={styles.syncStrong}>
                {records.length} présence{records.length > 1 ? "s" : ""} en attente de sync.
              </Text>{" "}
              Scannées depuis cet appareil, elles ne sont pas encore transmises à la Scolarité.
            </Text>
          </View>
        )}

        <View style={styles.subjectChips}>
          <Chips
            options={[
              { value: "all", label: "Toutes les matières" },
              ...classSubjects.map((s) => ({ value: s.code, label: s.short })),
            ]}
            selected={subject}
            onSelect={setSubject}
          />
        </View>

        {subject === "all" && inPeriod.length > 0 && (
          <View style={[styles.card, cardRaised]}>
            <Text style={styles.cardTitle}>Par matière</Text>
            {classSubjects.map((s, i) => {
              const own = inPeriod.filter((e) => e.subject.code === s.code);
              const r = attendanceRate(own);
              const absences = own.filter((e) => e.status === "absent").length;
              const meta = [
                `${own.length} séance${own.length > 1 ? "s" : ""}`,
                absences ? `${absences} absence${absences > 1 ? "s" : ""}` : null,
              ].filter(Boolean);
              const t = rateTone(r);
              const tint = tints[s.tint];
              return (
                <Pressable
                  key={s.code}
                  onPress={() => setSubject(s.code)}
                  style={({ pressed }) => [styles.subjectRow, i > 0 && styles.subjectRowBorder, pressed && { opacity: 0.7 }]}
                >
                  <View style={[styles.subjectIcon, { backgroundColor: tint.bg }]}>
                    <Ionicons name={s.icon} size={17} color={tint.fg} />
                  </View>
                  <View style={styles.subjectBody}>
                    <View style={styles.subjectTop}>
                      <Text style={styles.subjectName} numberOfLines={1}>
                        {s.name}
                      </Text>
                      <Text style={[styles.subjectRate, { color: t.fg }]}>{r === null ? "-" : `${r}%`}</Text>
                    </View>
                    <View style={styles.miniTrack}>
                      <View style={[styles.miniFill, { width: `${r ?? 0}%`, backgroundColor: t.bar }]} />
                    </View>
                    <Text style={styles.subjectMeta} numberOfLines={1}>
                      {own.length === 0 ? "Pas de séance sur la période" : meta.join(" · ")}
                    </Text>
                  </View>
                </Pressable>
              );
            })}
          </View>
        )}

        <Text style={styles.sectionTitle}>Historique</Text>
        {groups.length === 0 ? (
          <EmptyState
            icon="calendar-clear-outline"
            title={period === "S2" && semesterOf(now) !== "S2" ? "Le semestre 2 n'a pas encore commencé" : "Aucune séance sur cette période"}
            text="Changez de période ou de matière pour voir d'autres séances."
          />
        ) : (
          groups.map((g) => (
            <View key={g.label} style={[styles.card, cardRaised]}>
              <View style={styles.groupHead}>
                <Text style={styles.groupLabel}>{g.label}</Text>
                <Text style={styles.groupCount}>
                  {g.entries.length} séance{g.entries.length > 1 ? "s" : ""}
                </Text>
              </View>
              {g.entries.map((e) => (
                <AttendanceCard key={e.key} entry={e} onJustify={() => justify(e)} />
              ))}
            </View>
          ))
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

function Stat({ value, label, color }: { value: number; label: string; color: string }) {
  return (
    <View style={styles.stat}>
      <View style={styles.statTop}>
        <View style={[styles.statDot, { backgroundColor: color }]} />
        <Text style={styles.statValue}>{value}</Text>
      </View>
      <Text style={styles.statLabel} numberOfLines={1}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.paper },
  container: { paddingHorizontal: SCREEN_PADDING, paddingTop: 12, paddingBottom: 72 },
  headerBtn: {
    width: 48,
    height: 48,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    alignItems: "center",
    justifyContent: "center",
  },
  summary: { backgroundColor: colors.surface, borderRadius: radius.xl, padding: 20, marginTop: 14 },
  summaryTop: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start" },
  summaryLabel: { fontFamily: fontFamily.bodyMedium, fontSize: 14, color: colors.inkSecondary },
  summaryValue: { fontFamily: fontFamily.display, fontSize: 42, color: colors.ink, letterSpacing: -1, marginTop: 2 },
  summaryHint: { fontFamily: fontFamily.body, fontSize: 12.5, color: colors.inkMuted },
  summaryBadge: { borderRadius: radius.full, paddingHorizontal: 12, paddingVertical: 6 },
  summaryBadgeText: { fontFamily: fontFamily.bodySemiBold, fontSize: 13 },
  progressTrack: {
    flexDirection: "row",
    gap: 3,
    height: 10,
    borderRadius: 5,
    backgroundColor: colors.surfaceMuted,
    marginTop: 16,
    overflow: "hidden",
  },
  stats: { flexDirection: "row", marginTop: 18 },
  stat: { flex: 1, minWidth: 0 },
  statTop: { flexDirection: "row", alignItems: "center", gap: 6 },
  statDivider: { width: StyleSheet.hairlineWidth, alignSelf: "stretch", backgroundColor: colors.border, marginRight: 8 },
  statDot: { width: 8, height: 8, borderRadius: 4 },
  statValue: { fontFamily: fontFamily.bodyBold, fontSize: 20, color: colors.ink },
  statLabel: { fontFamily: fontFamily.body, fontSize: 11.5, color: colors.inkMuted, marginTop: 2 },
  syncCard: {
    flexDirection: "row",
    gap: 12,
    alignItems: "center",
    backgroundColor: colors.warningSoft,
    borderRadius: radius.lg,
    padding: 14,
    marginTop: 14,
  },
  syncIcon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.warning,
    alignItems: "center",
    justifyContent: "center",
  },
  syncText: { flex: 1, fontFamily: fontFamily.body, fontSize: 13, color: colors.warningInk, lineHeight: 19 },
  syncStrong: { fontFamily: fontFamily.bodySemiBold },
  subjectChips: { marginTop: 14 },
  card: { backgroundColor: colors.surface, borderRadius: radius.xl, paddingHorizontal: 16, paddingTop: 14, paddingBottom: 4, marginTop: 12 },
  groupHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  groupCount: { fontFamily: fontFamily.bodyMedium, fontSize: 12, color: colors.inkMuted },
  cardTitle: { fontFamily: fontFamily.bodyBold, fontSize: 16, color: colors.ink, marginBottom: 4 },
  subjectRow: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 12 },
  subjectRowBorder: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  subjectIcon: { width: 40, height: 40, borderRadius: 13, alignItems: "center", justifyContent: "center" },
  subjectBody: { flex: 1 },
  subjectTop: { flexDirection: "row", justifyContent: "space-between", gap: 8 },
  subjectName: { flex: 1, fontFamily: fontFamily.bodyMedium, fontSize: 14, color: colors.ink },
  subjectRate: { fontFamily: fontFamily.bodyBold, fontSize: 14 },
  miniTrack: { height: 5, borderRadius: 3, backgroundColor: colors.surfaceMuted, marginTop: 6, overflow: "hidden" },
  miniFill: { height: "100%", borderRadius: 3 },
  subjectMeta: { fontFamily: fontFamily.body, fontSize: 12, color: colors.inkMuted, marginTop: 5 },
  sectionTitle: { fontFamily: fontFamily.bodyBold, fontSize: 21, color: colors.ink, marginTop: 26, marginBottom: 2 },
  groupLabel: {
    fontFamily: fontFamily.bodySemiBold,
    fontSize: 12.5,
    color: colors.inkMuted,
    textTransform: "uppercase",
    letterSpacing: 0.5,
  },
});
