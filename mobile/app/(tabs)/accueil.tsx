import { useMemo, useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router } from "expo-router";
import {
  Bell,
  CalendarClock,
  CalendarDays,
  CheckCircle2,
  Clock,
  FileText,
  IdCard,
  QrCode,
  User,
} from "lucide-react-native";
import { useSession } from "@/lib/session";
import { useAttendance } from "@/lib/attendance";
import { useJustifications } from "@/lib/justifications";
import { HomeHeader } from "@/components/HomeHeader";
import { DayChips } from "@/components/DayChips";
import { HeroCarousel, HeroSlide } from "@/components/HeroCarousel";
import { SearchBar } from "@/components/SearchBar";
import { SectionHeader } from "@/components/SectionHeader";
import { QuickAccessGrid, QuickAccessItem } from "@/components/QuickAccessGrid";
import { classBase } from "@/data/students";
import { dayLabels, slotLabels, timetableSessions } from "@/data/timetable";
import { notifications } from "@/data/notifications";
import { colors } from "@/theme/colors";
import { radius, shadowCard } from "@/theme/layout";
import { fontFamily, fontSize } from "@/theme/typography";

const REAL_WEEKDAY_TO_TEMPLATE: Record<number, number> = { 1: 0, 2: 1, 3: 2, 4: 3, 5: 4 };
const TODAY_TEMPLATE_DAY = REAL_WEEKDAY_TO_TEMPLATE[new Date().getDay()] ?? 0;

export default function AccueilScreen() {
  const { student } = useSession();
  const { validatedSessionIds } = useAttendance(student?.matricule ?? null);
  const { justifications } = useJustifications(student?.matricule ?? null);
  const [selectedDay, setSelectedDay] = useState(TODAY_TEMPLATE_DAY);
  const [query, setQuery] = useState("");

  const base = student ? classBase(student.className) : "";
  const mySessions = useMemo(
    () =>
      timetableSessions
        .filter((s) => s.classe.split("+").map((c) => c.trim()).includes(base))
        .sort((a, b) => a.day - b.day || a.slot - b.slot),
    [base]
  );

  if (!student) return null;

  const pendingJustifications = justifications.filter((j) => j.status === "en_attente").length;
  const unreadNotifications = notifications.filter((n) => n.matricule === student.matricule).length;
  const todaySessions = mySessions.filter((s) => s.day === TODAY_TEMPLATE_DAY);

  const searchResults = query.trim()
    ? mySessions.filter((s) =>
        [s.title, s.teacher, s.room].some((f) => f.toLowerCase().includes(query.trim().toLowerCase()))
      )
    : null;
  const daySessions = mySessions.filter((s) => s.day === selectedDay);

  const heroSlides: HeroSlide[] = [
    {
      id: "identite",
      kicker: "Carte étudiant",
      title: student.name,
      subtitle: `${student.matricule} · ${student.className}`,
      ctaLabel: "Voir mon profil",
      icon: IdCard,
      gradient: ["#12C48B", "#0B7A54"],
      onPress: () => router.push("/(tabs)/profil"),
    },
    {
      id: "emploi",
      kicker: "Aujourd'hui",
      title: todaySessions[0]?.title ?? "Pas de séance aujourd'hui",
      subtitle: todaySessions[0] ? `${slotLabels[todaySessions[0].slot]} · ${todaySessions[0].room}` : "Profitez-en pour souffler",
      ctaLabel: "Voir l'emploi du temps",
      icon: CalendarClock,
      gradient: ["#2FB6D9", "#1C7A94"],
      onPress: () => router.push("/(tabs)/emploi-du-temps"),
    },
    {
      id: "justifications",
      kicker: "Absences",
      title: pendingJustifications > 0 ? `${pendingJustifications} en attente` : "Aucune en attente",
      subtitle: "Suivi de vos justifications",
      ctaLabel: "Justifier une absence",
      icon: FileText,
      gradient: ["#F0A02E", "#C97812"],
      onPress: () => router.push("/(tabs)/justifications"),
    },
  ];

  const quickAccess: QuickAccessItem[] = [
    {
      id: "emploi",
      label: "Emploi du temps",
      icon: CalendarDays,
      onPress: () => router.push("/(tabs)/emploi-du-temps"),
      gradient: ["#CDEFFA", "#8FD8F0"],
      iconColor: "#1C7A94",
    },
    {
      id: "justif",
      label: "Justifications",
      icon: FileText,
      onPress: () => router.push("/(tabs)/justifications"),
      gradient: ["#FCE4C2", "#F5C179"],
      iconColor: "#C97812",
    },
    {
      id: "scanner",
      label: "Scanner",
      icon: QrCode,
      onPress: () => router.push("/(tabs)/scanner"),
      gradient: [colors.accentSoft, "#8FE6C0"],
      iconColor: colors.accent,
    },
    {
      id: "notif",
      label: "Notifications",
      icon: Bell,
      onPress: () => router.push("/notifications"),
      gradient: ["#FBD8DE", "#F2A6B4"],
      iconColor: "#C23A56",
    },
    {
      id: "calendrier",
      label: "Calendrier",
      icon: CalendarDays,
      onPress: () => router.push("/calendrier"),
      gradient: ["#E1DBFB", "#BBADF5"],
      iconColor: "#6D4FD1",
    },
    {
      id: "profil",
      label: "Profil",
      icon: User,
      onPress: () => router.push("/(tabs)/profil"),
      gradient: [colors.accentSoft, "#8FE6C0"],
      iconColor: colors.accent,
    },
  ];

  const listToShow = searchResults ?? daySessions;

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
        <HomeHeader student={student} unreadCount={unreadNotifications} onPressNotif={() => router.push("/notifications")} />

        <DayChips selected={selectedDay} onSelect={setSelectedDay} />

        <View style={styles.section}>
          <HeroCarousel slides={heroSlides} />
        </View>

        <View style={styles.section}>
          <SearchBar value={query} onChangeText={setQuery} />
        </View>

        {!query && (
          <View style={styles.section}>
            <SectionHeader title="Accès rapide" />
            <QuickAccessGrid items={quickAccess} />
          </View>
        )}

        <View style={styles.section}>
          <SectionHeader title={searchResults ? "Résultats" : `Séances — ${dayLabels[selectedDay]}`} />
          {listToShow.length === 0 ? (
            <View style={[styles.emptyCard, shadowCard]}>
              <Text style={styles.emptyText}>
                {searchResults ? "Aucune séance ne correspond." : "Aucune séance ce jour-là."}
              </Text>
            </View>
          ) : (
            listToShow.map((s) => {
              const present = validatedSessionIds.includes(s.id);
              return (
                <View key={s.id} style={[styles.sessionCard, shadowCard]}>
                  <View style={styles.sessionIcon}>
                    <Clock size={18} color={colors.accent} />
                  </View>
                  <View style={styles.sessionBody}>
                    <Text style={styles.sessionTitle}>{s.title}</Text>
                    <Text style={styles.sessionMeta}>
                      {dayLabels[s.day]} · {slotLabels[s.slot]} · {s.room}
                    </Text>
                  </View>
                  {present && <CheckCircle2 size={18} color={colors.success} />}
                </View>
              );
            })
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.paper },
  container: { padding: 20, paddingBottom: 40 },
  section: { marginTop: 20 },
  emptyCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    padding: 18,
    borderWidth: 1,
    borderColor: colors.border,
  },
  emptyText: { fontFamily: fontFamily.body, fontSize: fontSize.sm, color: colors.inkMuted },
  sessionCard: {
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
  sessionIcon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.accentSoft,
    alignItems: "center",
    justifyContent: "center",
  },
  sessionBody: { flex: 1 },
  sessionTitle: { fontFamily: fontFamily.bodySemiBold, fontSize: fontSize.sm, color: colors.ink },
  sessionMeta: { fontFamily: fontFamily.body, fontSize: fontSize.xs, color: colors.inkMuted, marginTop: 1 },
});
