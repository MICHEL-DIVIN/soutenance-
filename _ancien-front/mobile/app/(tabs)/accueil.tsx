import { useMemo, useState } from "react";
import { NativeScrollEvent, NativeSyntheticEvent, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router } from "expo-router";
import { useSession } from "@/lib/session";
import { useAvatar } from "@/lib/avatar";
import {
  attendanceRate,
  filterByPeriod,
  Period,
  STATUS_LABEL,
  upcomingOccurrences,
  useHistory,
} from "@/lib/history";
import { addDays, formatShortDate, isoDate, relativeDayLabel, semesterOf, weekdayLong } from "@/lib/academic";
import { HomeHeader } from "@/components/HomeHeader";
import { HERO_ACCENTS, HERO_GRADIENTS, HeroCarousel, HeroSlide } from "@/components/HeroCarousel";
import { SearchBar } from "@/components/SearchBar";
import { SectionHeader } from "@/components/SectionHeader";
import { SubjectGrid } from "@/components/SubjectGrid";
import { AttendanceRailCard, JustifyFrameCard } from "@/components/HomeCards";
import { AttendanceList } from "@/components/AttendanceRow";
import { EmptyState } from "@/components/EmptyState";
import { useNotifications } from "@/lib/notifications";
import { sessionsForClass, slotLabel } from "@/data/timetable";
import { subjectByCode } from "@/data/subjects";
import { colors } from "@/theme/colors";
import { SCREEN_PADDING } from "@/theme/layout";
import { fontFamily } from "@/theme/typography";

function normalize(s: string) {
  return s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "");
}

export default function AccueilScreen() {
  const { student } = useSession();
  const { uri: photoUri } = useAvatar(student?.matricule ?? null);
  const { history, now, records } = useHistory(student);
  const [query, setQuery] = useState("");
  const [scrolled, setScrolled] = useState(false);
  const [heroIndex, setHeroIndex] = useState(0);
  const { unreadCount } = useNotifications(student);

  const classSubjects = useMemo(() => {
    if (!student) return [];
    const codes = [...new Set(sessionsForClass(student.className).map((s) => s.subject))];
    return codes.map(subjectByCode);
  }, [student]);

  if (!student) return null;

  const period: Period = semesterOf(now) ?? "S1";
  const periodHistory = filterByPeriod(history, period, now);
  const subjectRates = classSubjects.map((subject) => ({
    subject,
    rate: attendanceRate(periodHistory.filter((e) => e.subject.code === subject.code)),
  }));

  const today = isoDate(now);
  const pendingSync = records.filter((r) => r.date <= today).length;

  const syncBadge =
    pendingSync > 0
      ? {
          icon: "sync" as const,
          label: `${pendingSync} présence(s) en attente de synchronisation`,
          onPress: () => router.push("/(tabs)/presences"),
        }
      : undefined;

  const IMG_BOOKS = require("../../assets/images/hero_student_laptop.png");
  const IMG_BOOKS_RATIO = 900 / 627; // dimensions réelles du PNG, image paysage

  // Carte 1 (bleue) : séance en cours, sinon prochaine séance.
  const occ = upcomingOccurrences(student, now, 1)[0];
  const heroSlides: HeroSlide[] = [];
  if (occ) {
    const ongoing = occ.start <= now && now < occ.end;
    const scanned = records.some((r) => r.sessionId === occ.session.id && r.date === isoDate(occ.date));
    const tomorrow = isoDate(addDays(now, 1)) === isoDate(occ.date);
    const dayLabel =
      isoDate(occ.date) === today ? "Aujourd'hui" : tomorrow ? "Demain" : `${weekdayLong(occ.date)} ${formatShortDate(occ.date)}`;
    heroSlides.push({
      id: "seance",
      kicker: ongoing ? `Séance en cours • ${slotLabel(occ.session.slot)}` : `${dayLabel} • ${slotLabel(occ.session.slot)}`,
      title: occ.session.title,
      subtitle: `${occ.session.room} - ${occ.session.teacher}`,
      ctaLabel: ongoing ? (scanned ? "Présence envoyée" : "Scanner mon code") : "Emploi du temps",
      ctaIcon: ongoing && scanned ? "checkmark-circle" : undefined,
      onPress: ongoing
        ? () => router.push(scanned ? "/(tabs)/presences" : "/(tabs)/scanner")
        : () => router.push("/(tabs)/emploi-du-temps"),
      image: IMG_BOOKS,
      imageRatio: IMG_BOOKS_RATIO,
      gradient: HERO_GRADIENTS.blue,
      accent: HERO_ACCENTS.blue,
      badge: syncBadge,
    });
  } else {
    heroSlides.push({
      id: "seance",
      kicker: "Emploi du temps",
      title: "Aucune séance prévue",
      subtitle: "Rien au programme ces deux prochaines semaines",
      ctaLabel: "Calendrier",
      onPress: () => router.push("/calendrier"),
      image: IMG_BOOKS,
      imageRatio: IMG_BOOKS_RATIO,
      gradient: HERO_GRADIENTS.blue,
      accent: HERO_ACCENTS.blue,
      badge: syncBadge,
    });
  }

  // Carte 2 : assiduité du semestre, lue sur le rail des dernières séances.
  const currentSem = semesterOf(now) ?? "S1";
  const semHistory = filterByPeriod(history, currentSem, now);
  const semRate = attendanceRate(semHistory);
  heroSlides.push({
    id: "assiduite",
    accent: colors.success,
    content: (
      <AttendanceRailCard
        semester={currentSem}
        rate={semRate}
        sessions={semHistory.length}
        recent={semHistory.slice(0, 12).map((e) => e.status).reverse()}
        onPress={() => router.push("/(tabs)/presences")}
      />
    ),
  });

  // Carte 3 : absences restant à justifier, cadrées par les coins du scanner.
  const toJustify = semHistory.filter((e) => e.status === "absent" && !e.justification);
  heroSlides.push({
    id: "justifier",
    accent: colors.primary,
    content: (
      <JustifyFrameCard
        count={toJustify.length}
        items={toJustify.map((e) => ({ subject: e.subject.name, when: relativeDayLabel(e.date, now) }))}
        onPress={() =>
          toJustify.length > 0
            ? router.push({
                pathname: "/justifications",
                params: {
                  occurrence: toJustify[0].key,
                  label: `${formatShortDate(toJustify[0].date)} · ${slotLabel(toJustify[0].session.slot)} - ${toJustify[0].subject.name}`,
                },
              })
            : router.push("/justifications")
        }
      />
    ),
  });

  const q = normalize(query.trim());
  const searching = q.length > 0;
  const historyResults = searching
    ? history.filter((e) =>
        [
          e.session.title,
          e.subject.name,
          e.session.teacher,
          e.session.room,
          formatShortDate(e.date),
          relativeDayLabel(e.date, now),
          weekdayLong(e.date),
          STATUS_LABEL[e.status],
        ].some((f) => normalize(f).includes(q))
      )
    : [];
  const recent = periodHistory.slice(0, 5);

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <HomeHeader
        student={student}
        photoUri={photoUri}
        unreadCount={unreadCount}
        scrolled={scrolled}
        onPressAvatar={() => router.push("/(tabs)/profil")}
        onPressNotif={() => router.push("/notifications")}
      />
      <ScrollView
        contentContainerStyle={styles.container}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        scrollEventThrottle={16}
        onScroll={(e: NativeSyntheticEvent<NativeScrollEvent>) => {
          const y = e.nativeEvent.contentOffset.y > 0;
          if (y !== scrolled) setScrolled(y);
        }}
      >
        <View style={styles.hero}>
          <HeroCarousel slides={heroSlides} onActiveChange={setHeroIndex} />
        </View>

        <View style={styles.search}>
          <SearchBar value={query} onChangeText={setQuery} accent={heroSlides[heroIndex]?.id === "assiduite" ? colors.success : colors.primary} />
        </View>

        {searching ? (
          <View style={styles.section}>
            <SectionHeader title="Résultats" />
            {historyResults.length === 0 ? (
              <EmptyState
                icon="search-outline"
                title="Aucun résultat"
                text="Essayez un nom de matière, d'enseignant, une salle ou une date (ex. « 12 sept. »)."
              />
            ) : (
              <>
                <Text style={styles.resultCount}>
                  {historyResults.length} séance{historyResults.length > 1 ? "s" : ""} dans votre historique
                </Text>
                <AttendanceList
                  entries={historyResults.slice(0, 20)}
                  now={now}
                  onPressEntry={(e) => router.push({ pathname: "/(tabs)/presences", params: { matiere: e.subject.code } })}
                />
              </>
            )}
          </View>
        ) : (
          <>
            <View style={styles.section}>
              <SectionHeader title="Mes matières" />
              <SubjectGrid
                items={subjectRates}
                onPress={(s) => router.push({ pathname: "/(tabs)/presences", params: { matiere: s.code } })}
              />
            </View>

            <View style={styles.section}>
              <SectionHeader
                title="Dernières séances"
                onAction={recent.length > 0 ? () => router.push("/(tabs)/presences") : undefined}
              />
              {recent.length === 0 ? (
                <EmptyState
                  icon="time-outline"
                  title={period === "S2" && semesterOf(now) !== "S2" ? "Le semestre 2 n'a pas encore commencé" : "Aucune séance passée sur cette période"}
                  text="Vos présences apparaîtront ici au fil des séances."
                />
              ) : (
                <AttendanceList
                  entries={recent}
                  now={now}
                  onPressEntry={(e) => router.push({ pathname: "/(tabs)/presences", params: { matiere: e.subject.code } })}
                />
              )}
            </View>
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.paper },
  container: { paddingHorizontal: SCREEN_PADDING, paddingTop: 4, paddingBottom: 72 },
  hero: { marginTop: 8 },
  search: { marginTop: 16 },
  section: { marginTop: 24 },
  resultCount: { fontFamily: fontFamily.body, fontSize: 13, color: colors.inkMuted, marginBottom: 10 },
});
