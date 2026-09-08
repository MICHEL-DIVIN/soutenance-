import { useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { CheckCircle2 } from "lucide-react-native";
import { useSession } from "@/lib/session";
import { useAttendance } from "@/lib/attendance";
import { DayChips } from "@/components/DayChips";
import { classBase } from "@/data/students";
import { dayLabels, slotLabels, timetableSessions, TimetableSession } from "@/data/timetable";
import { colors } from "@/theme/colors";
import { radius, shadowCard } from "@/theme/layout";
import { fontFamily, fontSize } from "@/theme/typography";

const REAL_WEEKDAY_TO_TEMPLATE: Record<number, number> = { 1: 0, 2: 1, 3: 2, 4: 3, 5: 4 };
const TODAY_TEMPLATE_DAY = REAL_WEEKDAY_TO_TEMPLATE[new Date().getDay()] ?? 0;

const TYPE_COLOR: Record<TimetableSession["type"], { fg: string; bg: string }> = {
  CM: { fg: colors.accent, bg: colors.accentSoft },
  TD: { fg: colors.warning, bg: colors.warningSoft },
  TP: { fg: colors.success, bg: colors.successSoft },
};

function sessionMatchesClass(sessionClasse: string, studentClassBase: string) {
  return sessionClasse
    .split("+")
    .map((c) => c.trim())
    .includes(studentClassBase);
}

// Vue "agenda" — une colonne d'horaires reliés par une ligne verticale, un
// créneau par ligne (occupé ou libre), plutôt qu'une simple liste de cartes
// empilées : c'est ce rythme calendrier qui donnait l'impression d'un
// écran peu abouti.
export default function EmploiDuTempsScreen() {
  const { student } = useSession();
  const { validatedSessionIds } = useAttendance(student?.matricule ?? null);
  const [selectedDay, setSelectedDay] = useState(TODAY_TEMPLATE_DAY);

  if (!student) return null;

  const base = classBase(student.className);
  const daySessions = timetableSessions
    .filter((s) => sessionMatchesClass(s.classe, base))
    .filter((s) => s.day === selectedDay)
    .sort((a, b) => a.slot - b.slot);

  const rows = slotLabels.map((label, slot) => ({
    slot,
    label,
    session: daySessions.find((s) => s.slot === slot) ?? null,
  }));
  const isEmptyDay = daySessions.length === 0;

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <View style={styles.headerBlock}>
        <Text style={styles.header}>Emploi du temps</Text>
        <Text style={styles.subheader}>{student.className} · Semestre 1</Text>
      </View>

      <View style={styles.chipsWrap}>
        <DayChips selected={selectedDay} onSelect={setSelectedDay} />
      </View>

      <ScrollView contentContainerStyle={styles.container}>
        {isEmptyDay ? (
          <View style={[styles.emptyCard, shadowCard]}>
            <Text style={styles.emptyText}>Aucune séance ce jour-là — {dayLabels[selectedDay]} est libre.</Text>
          </View>
        ) : (
          rows.map((row, i) => {
            const isLast = i === rows.length - 1;
            const tone = row.session ? TYPE_COLOR[row.session.type] : null;
            const present = row.session ? validatedSessionIds.includes(row.session.id) : false;
            return (
              <View key={row.slot} style={styles.row}>
                <View style={styles.timeCol}>
                  <Text style={styles.timeLabel}>{row.label.split(" - ")[0]}</Text>
                  <View style={styles.timeLine}>
                    <View style={[styles.node, row.session && { backgroundColor: colors.accent }]} />
                    {!isLast && <View style={styles.connector} />}
                  </View>
                </View>

                {row.session ? (
                  <View style={[styles.card, shadowCard, { borderLeftColor: tone!.fg }]}>
                    <View style={styles.cardTop}>
                      <View style={[styles.typeBadge, { backgroundColor: tone!.bg }]}>
                        <Text style={[styles.typeBadgeText, { color: tone!.fg }]}>{row.session.type}</Text>
                      </View>
                      {present && (
                        <View style={styles.presentBadge}>
                          <CheckCircle2 size={12} color={colors.success} />
                          <Text style={styles.presentBadgeText}>Présent</Text>
                        </View>
                      )}
                    </View>
                    <Text style={styles.cardTitle}>{row.session.title}</Text>
                    <Text style={styles.cardMeta}>
                      {row.session.teacher} · {row.session.room}
                    </Text>
                  </View>
                ) : (
                  <View style={styles.emptySlot}>
                    <Text style={styles.emptySlotText}>Libre</Text>
                  </View>
                )}
              </View>
            );
          })
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const TIME_COL_WIDTH = 56;

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.paper },
  headerBlock: { paddingHorizontal: 20, paddingTop: 4 },
  header: { fontFamily: fontFamily.displaySemiBold, fontSize: fontSize.xl, color: colors.ink },
  subheader: { fontFamily: fontFamily.body, fontSize: fontSize.sm, color: colors.inkMuted, marginTop: 2 },
  chipsWrap: { paddingHorizontal: 20, marginTop: 14, marginBottom: 4 },
  container: { padding: 20, paddingBottom: 40 },
  row: { flexDirection: "row" },
  timeCol: { width: TIME_COL_WIDTH, alignItems: "center" },
  timeLabel: { fontFamily: fontFamily.bodyMedium, fontSize: 11, color: colors.inkMuted, marginBottom: 6 },
  timeLine: { flex: 1, alignItems: "center" },
  node: { width: 10, height: 10, borderRadius: 5, backgroundColor: colors.border },
  connector: { width: 2, flex: 1, backgroundColor: colors.border, marginTop: 2, minHeight: 46 },
  card: {
    flex: 1,
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderLeftWidth: 3,
    padding: 14,
    marginBottom: 20,
    gap: 4,
    borderWidth: 1,
    borderColor: colors.border,
  },
  cardTop: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  typeBadge: { borderRadius: radius.sm, paddingHorizontal: 8, paddingVertical: 3, alignSelf: "flex-start" },
  typeBadgeText: { fontFamily: fontFamily.bodyBold, fontSize: 11 },
  presentBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
    backgroundColor: colors.successSoft,
    borderRadius: 8,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  presentBadgeText: { fontFamily: fontFamily.bodySemiBold, fontSize: 10, color: colors.success },
  cardTitle: { fontFamily: fontFamily.bodySemiBold, fontSize: fontSize.base, color: colors.ink },
  cardMeta: { fontFamily: fontFamily.body, fontSize: fontSize.xs, color: colors.inkMuted },
  emptySlot: {
    flex: 1,
    justifyContent: "center",
    paddingVertical: 10,
    marginBottom: 20,
  },
  emptySlotText: { fontFamily: fontFamily.body, fontSize: fontSize.xs, color: colors.inkMuted },
  emptyCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    padding: 20,
    borderWidth: 1,
    borderColor: colors.border,
  },
  emptyText: { fontFamily: fontFamily.body, fontSize: fontSize.sm, color: colors.inkMuted },
});
