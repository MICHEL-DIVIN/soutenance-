import { Pressable, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { HistoryEntry } from "@/lib/history";
import { formatShortDate, relativeDayLabel, weekdayLong } from "@/lib/academic";
import { formatMinutes, slots } from "@/data/timetable";
import { StatusPill, STATUS_TONE } from "@/components/StatusPill";
import { IoniconName } from "@/data/subjects";
import { colors, tints } from "@/theme/colors";
import { cardPressed, cardRaised, radius } from "@/theme/layout";
import { fontFamily } from "@/theme/typography";

const SHORT_STATUS: Record<HistoryEntry["status"], { label: string; icon: IoniconName }> = {
  present: { label: "Présent", icon: "checkmark-circle" },
  absent: { label: "Absent", icon: "close-circle" },
  justifie: { label: "Justifié", icon: "document-text" },
  sync: { label: "En attente", icon: "sync" },
};

/** Dernières séances : regroupées par jour, une carte aérée par séance.
 * Sobre et monochrome : horaire à gauche, filet fin, matière et type/salle,
 * statut en toutes lettres à droite. Seules les absences ressortent, en
 * bleu (la couleur de l'app). Toute la carte est cliquable. */
export function AttendanceList({
  entries,
  now,
  onPressEntry,
  justifyAbsences = false,
}: {
  entries: HistoryEntry[];
  now: Date;
  onPressEntry: (entry: HistoryEntry) => void;
  /** Écran Présences : les absences non justifiées invitent à justifier. */
  justifyAbsences?: boolean;
}) {
  const groups: { key: string; title: string; date: string; items: HistoryEntry[] }[] = [];
  entries.forEach((e) => {
    const key = e.date.toDateString();
    const last = groups[groups.length - 1];
    if (last && last.key === key) last.items.push(e);
    else {
      const rel = relativeDayLabel(e.date, now);
      const named = rel === "Aujourd'hui" || rel === "Hier";
      groups.push({
        key,
        title: named ? rel : `${weekdayLong(e.date)} ${formatShortDate(e.date)}`,
        date: named ? `${weekdayLong(e.date).toLowerCase()} ${formatShortDate(e.date)}` : "",
        items: [e],
      });
    }
  });

  return (
    <View style={styles.groups}>
      {groups.map((g) => (
        <View key={g.key}>
          <View style={styles.dayRow}>
            <Text style={styles.dayTitle}>{g.title}</Text>
            {g.date ? <Text style={styles.dayDate}>{g.date}</Text> : null}
            <View style={styles.dayRule} />
            <Text style={styles.dayCount}>
              {g.items.length} séance{g.items.length > 1 ? "s" : ""}
            </Text>
          </View>

          {g.items.map((e) => {
            const short = SHORT_STATUS[e.status];
            const slot = slots[e.session.slot];
            const toJustify = justifyAbsences && e.status === "absent" && !e.justification;
            const label = e.justification
              ? "Justif. envoyée"
              : short.label;
            // Une seule couleur d'accent (le bleu de l'app) pour ce qui demande
            // de l'attention ; tout le reste reste neutre.
            const flagged = e.status === "absent" && !e.justification;
            return (
              <Pressable
                key={e.key}
                onPress={() => onPressEntry(e)}
                accessibilityRole="button"
                accessibilityLabel={`${e.subject.name}, ${g.title} ${formatMinutes(slot.start)}, ${label}`}
                style={({ pressed }) => [styles.item, pressed && styles.itemPressed]}
              >
                <View style={styles.timeCol}>
                  <Text style={styles.timeStart} numberOfLines={1}>
                    {formatMinutes(slot.start)}
                  </Text>
                  <Text style={styles.timeEnd} numberOfLines={1}>
                    {formatMinutes(slot.end)}
                  </Text>
                </View>

                <View style={styles.divider} />

                <View style={styles.itemBody}>
                  <Text style={styles.itemTitle} numberOfLines={1}>
                    {e.subject.name}
                  </Text>
                  <View style={styles.bottomRow}>
                    <Text style={styles.metaText} numberOfLines={1}>
                      {e.session.type} · {e.session.room}
                    </Text>
                    <View style={styles.statusCol}>
                      {flagged && <View style={styles.flagDot} />}
                      <Text style={[styles.statusText, flagged && styles.statusFlagged]} numberOfLines={1}>
                        {label}
                      </Text>
                      {toJustify && <Ionicons name="chevron-forward" size={14} color={colors.primary} />}
                    </View>
                  </View>
                </View>
              </Pressable>
            );
          })}
        </View>
      ))}
    </View>
  );
}

/** Carte détaillée pour l'écran Présences. */
export function AttendanceCard({
  entry,
  onJustify,
}: {
  entry: HistoryEntry;
  onJustify?: () => void;
}) {
  const tint = tints[entry.subject.tint];
  const s = slots[entry.session.slot];
  const canJustify = entry.status === "absent" && !entry.justification && onJustify;

  return (
    <View style={styles.card}>
      <View style={[styles.icon, { backgroundColor: tint.bg }]}>
        <Ionicons name={entry.subject.icon} size={20} color={tint.fg} />
      </View>
      <View style={styles.body}>
        {/* Nom de la matière sur toute la largeur ; le statut passe dessous
            pour ne plus tronquer le nom. */}
        <Text style={styles.title} numberOfLines={1}>
          {entry.subject.name}
        </Text>
        <Text style={styles.meta} numberOfLines={1}>
          {entry.session.type} · {formatMinutes(s.start)} - {formatMinutes(s.end)} · {entry.session.room}
        </Text>
        <View style={styles.footer}>
          <StatusPill status={entry.status} />
          {entry.justification && <Text style={styles.note}>Justification en attente</Text>}
          {canJustify && (
            <Pressable onPress={onJustify} hitSlop={6} style={({ pressed }) => [styles.justify, pressed && { opacity: 0.7 }]}>
              <Text style={styles.justifyText}>Justifier</Text>
              <Ionicons name="arrow-forward" size={13} color={colors.primary} />
            </Pressable>
          )}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  groups: { gap: 18 },
  dayRow: { flexDirection: "row", alignItems: "baseline", gap: 8, marginBottom: 10 },
  dayTitle: { fontFamily: fontFamily.bodyBold, fontSize: 15, color: colors.ink },
  dayDate: { fontFamily: fontFamily.body, fontSize: 13, color: colors.inkMuted },
  dayRule: { flex: 1, height: 1, backgroundColor: colors.border, alignSelf: "center", marginHorizontal: 4 },
  dayCount: { fontFamily: fontFamily.bodyMedium, fontSize: 12, color: colors.inkMuted },
  // Relief façon BILINKS (cardRaised) : contour clair + ombre bleutée
  // diffuse ; à l'appui, contour bleu et léger rétrécissement.
  item: {
    ...cardRaised,
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    backgroundColor: colors.surface,
    borderRadius: 18,
    paddingVertical: 16,
    paddingHorizontal: 16,
    marginBottom: 12,
  },
  itemPressed: cardPressed,
  timeCol: { width: 54 },
  timeStart: { fontFamily: fontFamily.bodyBold, fontSize: 15, color: colors.ink, fontVariant: ["tabular-nums"] },
  timeEnd: { fontFamily: fontFamily.body, fontSize: 12.5, color: colors.inkMuted, marginTop: 3, fontVariant: ["tabular-nums"] },
  divider: { width: StyleSheet.hairlineWidth, alignSelf: "stretch", backgroundColor: colors.border },
  itemBody: { flex: 1, minWidth: 0 },
  itemTitle: { fontFamily: fontFamily.bodySemiBold, fontSize: 15.5, color: colors.ink, letterSpacing: -0.2 },
  bottomRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10, marginTop: 5 },
  metaText: { flexShrink: 1, fontFamily: fontFamily.body, fontSize: 13, color: colors.inkMuted },
  statusCol: { flexDirection: "row", alignItems: "center", gap: 6 },
  flagDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.primary },
  statusText: { fontFamily: fontFamily.bodyMedium, fontSize: 13, color: colors.inkMuted },
  statusFlagged: { fontFamily: fontFamily.bodySemiBold, color: colors.primary },
  card: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 12,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
  },
  icon: { width: 42, height: 42, borderRadius: radius.md, alignItems: "center", justifyContent: "center" },
  body: { flex: 1, gap: 2 },
  title: { fontFamily: fontFamily.bodySemiBold, fontSize: 15, color: colors.ink },
  meta: { fontFamily: fontFamily.body, fontSize: 12.5, color: colors.inkMuted },
  footer: { flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: 10, marginTop: 8 },
  note: { fontFamily: fontFamily.bodyMedium, fontSize: 12, color: colors.inkMuted },
  justify: { flexDirection: "row", alignItems: "center", gap: 4 },
  justifyText: { fontFamily: fontFamily.bodySemiBold, fontSize: 12.5, color: colors.primary },
});
