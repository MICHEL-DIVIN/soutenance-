import { useMemo, useState } from "react";
import { Pressable, SectionList, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useSession } from "@/lib/session";
import { AppNotification, buildSections, NotificationType, useNotifications } from "@/lib/notifications";
import { NotificationItem } from "@/components/NotificationItem";
import { BackButton, GoBadge } from "@/components/EduIcons";
import { goBack } from "@/components/ScreenHeader";
import { Chips } from "@/components/Chips";
import { EmptyState } from "@/components/EmptyState";
import { colors } from "@/theme/colors";
import { SCREEN_PADDING } from "@/theme/layout";
import { fontFamily } from "@/theme/typography";

// Notifications eduKa : le fil de la journée scolaire, jour par jour, sur le
// rail horaire de l'emploi du temps. En tête, ce qui demande une action
// (absences à justifier) ; les filtres suivent les rubriques de l'app.
type Filter = "all" | "unread" | "presences" | "seances" | "demarches" | "calendrier";

const GROUPS: Record<Exclude<Filter, "all" | "unread">, NotificationType[]> = {
  presences: ["ABSENCE"],
  seances: ["SEANCE"],
  demarches: ["JUSTIFICATION", "SYNC"],
  calendrier: ["CALENDRIER"],
};

export default function NotificationsScreen() {
  const { student, hydrated } = useSession();
  const { items, unreadCount, readOne, readAll, now } = useNotifications(student);
  const [filter, setFilter] = useState<Filter>("all");

  const list = useMemo(() => {
    if (filter === "all") return items;
    if (filter === "unread") return items.filter((n) => !n.read);
    return items.filter((n) => GROUPS[filter].includes(n.type));
  }, [items, filter]);
  const sections = useMemo(() => buildSections(list, now), [list, now]);

  const toJustify = items.filter((n) => n.type === "ABSENCE" && n.href !== "/(tabs)/presences");

  const count = (f: Filter) =>
    f === "all" ? items.length : f === "unread" ? unreadCount : items.filter((n) => GROUPS[f].includes(n.type)).length;
  const options: { value: Filter; label: string }[] = (
    [
      ["all", "Tout"],
      ["unread", "Non lues"],
      ["presences", "Présences"],
      ["seances", "Séances"],
      ["demarches", "Démarches"],
      ["calendrier", "Calendrier"],
    ] as [Filter, string][]
  )
    .filter(([f]) => f === "all" || count(f) > 0)
    .map(([f, label]) => ({ value: f, label: count(f) > 0 ? `${label} ${count(f)}` : label }));

  if (!hydrated) return null;

  const open = (n: AppNotification) => {
    readOne(n.id);
    router.push(n.href);
  };

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <SectionList
        sections={sections}
        keyExtractor={(item) => item.id}
        stickySectionHeadersEnabled={false}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        ListHeaderComponent={
          <View>
            <View style={styles.topBar}>
              <BackButton onPress={goBack} />
              <Pressable
                onPress={readAll}
                disabled={unreadCount === 0}
                hitSlop={8}
                accessibilityRole="button"
                style={({ pressed }) => [styles.readAll, pressed && { opacity: 0.7 }]}
              >
                <Ionicons name="checkmark-done" size={17} color={unreadCount > 0 ? colors.primary : colors.inkMuted} />
                <Text style={[styles.readAllText, unreadCount === 0 && { color: colors.inkMuted }]}>Tout marquer comme lu</Text>
              </Pressable>
            </View>

            <View style={styles.titleRow}>
              <Text style={styles.title}>Notifications</Text>
              {unreadCount > 0 && (
                <View style={styles.unreadBadge}>
                  <Text style={styles.unreadBadgeText}>{unreadCount}</Text>
                </View>
              )}
            </View>
            <Text style={styles.subtitle}>
              {unreadCount > 0
                ? `${unreadCount} nouvelle${unreadCount > 1 ? "s" : ""} depuis votre dernière visite`
                : "Vous êtes à jour"}
            </Text>

            {toJustify.length > 0 && (
              <Pressable
                onPress={() => open(toJustify[0])}
                style={({ pressed }) => [styles.todo, pressed && { opacity: 0.92 }]}
                accessibilityRole="button"
              >
                <View style={styles.todoIcon}>
                  <Ionicons name="document-attach" size={20} color={colors.white} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.todoTitle}>
                    {toJustify.length} absence{toJustify.length > 1 ? "s" : ""} à justifier
                  </Text>
                  <Text style={styles.todoText}>Envoyez un justificatif à la Scolarité.</Text>
                </View>
                <GoBadge tone="primary" />
              </Pressable>
            )}

            <View style={styles.filters}>
              <Chips options={options} selected={filter} onSelect={setFilter} />
            </View>
          </View>
        }
        renderSectionHeader={({ section }) => (
          <View style={styles.dayHeader}>
            <Text style={styles.dayTitle}>{section.title}</Text>
            {section.date ? <Text style={styles.dayDate}>{section.date}</Text> : null}
          </View>
        )}
        renderItem={({ item, index, section }) => (
          <NotificationItem
            item={item}
            first={index === 0}
            last={index === section.data.length - 1}
            onPress={() => open(item)}
          />
        )}
        ListEmptyComponent={
          <View style={styles.empty}>
            <EmptyState
              icon="notifications-off-outline"
              title={filter === "unread" ? "Aucune notification non lue" : "Rien dans cette rubrique"}
              text="Absences et rappels de séance arrivent ici au fil de la journée."
            />
          </View>
        }
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.paper },
  content: { paddingHorizontal: SCREEN_PADDING, paddingBottom: 40 },
  topBar: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingTop: 8 },
  readAll: { flexDirection: "row", alignItems: "center", gap: 5, paddingVertical: 6 },
  readAllText: { fontFamily: fontFamily.bodySemiBold, fontSize: 13.5, color: colors.primary },
  titleRow: { flexDirection: "row", alignItems: "center", gap: 10, marginTop: 18 },
  title: { fontFamily: fontFamily.display, fontSize: 30, color: colors.ink, letterSpacing: -0.8 },
  unreadBadge: {
    minWidth: 28,
    height: 28,
    borderRadius: 14,
    paddingHorizontal: 8,
    backgroundColor: colors.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  unreadBadgeText: { fontFamily: fontFamily.bodyBold, fontSize: 13, color: colors.white },
  subtitle: { fontFamily: fontFamily.body, fontSize: 14, color: colors.inkSecondary, marginTop: 4 },
  todo: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    marginTop: 18,
    padding: 14,
    borderRadius: 16,
    backgroundColor: colors.primarySoft,
    borderWidth: 1,
    borderColor: colors.primarySoftStrong,
  },
  todoIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  todoTitle: { fontFamily: fontFamily.bodyBold, fontSize: 15, color: colors.ink },
  todoText: { fontFamily: fontFamily.body, fontSize: 12.5, color: colors.inkSecondary, marginTop: 1 },
  filters: { marginTop: 16, marginBottom: 4 },
  dayHeader: { flexDirection: "row", alignItems: "baseline", gap: 8, marginTop: 18, marginBottom: 6 },
  dayTitle: { fontFamily: fontFamily.bodyBold, fontSize: 16, color: colors.ink },
  dayDate: { fontFamily: fontFamily.body, fontSize: 13, color: colors.inkMuted },
  empty: { paddingTop: 24 },
});
