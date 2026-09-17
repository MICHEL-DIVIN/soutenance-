import { Pressable, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { AppNotification, NotificationType } from "@/lib/notifications";
import { IoniconName } from "@/data/subjects";
import { EduArrow } from "@/components/EduIcons";
import { colors } from "@/theme/colors";
import { fontFamily } from "@/theme/typography";

// Notification eduKa : une ligne du fil de la journée, sur le même rail
// horaire que l'emploi du temps (heure à gauche, point sur la ligne, carte à
// droite). Le type se lit à la couleur du point et à la petite étiquette
// au-dessus du titre, plutôt qu'à un gros carré d'icône.
type Meta = {
  label: string;
  icon: IoniconName;
  color: string;
  soft: string;
  action: string;
  /** "info" : pas d'action à faire, juste un état. */
  kind: "action" | "info";
};

export const NOTIFICATION_META: Record<NotificationType, Meta> = {
  ABSENCE: { label: "Absence", icon: "alert-circle", color: "#DC2626", soft: "#FEF2F2", action: "Justifier", kind: "action" },
  SYNC: { label: "Synchronisation", icon: "sync", color: "#D97706", soft: "#FFFBEB", action: "Non transmise à la Scolarité", kind: "info" },
  JUSTIFICATION: { label: "Justificatif", icon: "document-text", color: "#7C3AED", soft: "#F5F3FF", action: "En attente de traitement", kind: "info" },
  SEANCE: { label: "Séance", icon: "calendar", color: colors.primary, soft: colors.primarySoft, action: "Voir la séance", kind: "action" },
  CALENDRIER: { label: "Calendrier", icon: "flag", color: "#4F46E5", soft: "#EEF2FF", action: "Voir le calendrier", kind: "action" },
};

export function formatClock(date: Date) {
  return `${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`;
}

export function NotificationItem({
  item,
  first,
  last,
  onPress,
}: {
  item: AppNotification;
  first: boolean;
  last: boolean;
  onPress?: () => void;
}) {
  const meta = NOTIFICATION_META[item.type];
  const justified = item.type === "ABSENCE" && item.href === "/(tabs)/presences";
  const action = justified ? "Justificatif envoyé" : meta.action;
  const kind = justified ? "info" : meta.kind;

  return (
    <View style={styles.row}>
      <Text style={[styles.clock, !item.read && styles.clockUnread]}>{formatClock(item.createdAt)}</Text>

      <View style={styles.rail}>
        {!(first && last) && (
          <View style={[styles.railLine, first && styles.railLineFirst, last && styles.railLineLast]} />
        )}
        <View
          style={[
            styles.dot,
            item.read
              ? { backgroundColor: colors.paper, borderColor: colors.inkMuted }
              : { backgroundColor: meta.color, borderColor: colors.paper, shadowColor: meta.color },
          ]}
        />
      </View>

      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={`${meta.label}${item.read ? "" : ", non lue"} : ${item.title}`}
        style={({ pressed }) => [
          styles.card,
          !item.read && { borderColor: meta.color + "33", backgroundColor: "#FFFFFF" },
          item.read && styles.cardRead,
          pressed && styles.pressed,
        ]}
      >
        <View style={styles.typeRow}>
          <Ionicons name={meta.icon} size={13} color={meta.color} />
          <Text style={[styles.typeLabel, { color: meta.color }]}>{meta.label}</Text>
          {!item.read && <Text style={styles.newTag}>Nouveau</Text>}
        </View>
        <Text style={[styles.title, item.read && styles.titleRead]} numberOfLines={2}>
          {item.title}
        </Text>
        <Text style={styles.body} numberOfLines={2}>
          {item.body}
        </Text>
        {kind === "action" ? (
          <View style={styles.actionRow}>
            <Text style={[styles.actionText, { color: meta.color }]}>{action}</Text>
            <EduArrow size={16} color={meta.color} strokeWidth={2.4} />
          </View>
        ) : (
          <View style={[styles.infoChip, { backgroundColor: meta.soft }]}>
            <Text style={[styles.infoText, { color: meta.color }]}>{action}</Text>
          </View>
        )}
      </Pressable>
    </View>
  );
}

const RAIL = 22;
const DOT = 14;

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "stretch" },
  clock: {
    width: 44,
    paddingTop: 15,
    fontFamily: fontFamily.bodyMedium,
    fontSize: 12,
    color: colors.inkMuted,
    fontVariant: ["tabular-nums"],
  },
  clockUnread: { color: colors.ink, fontFamily: fontFamily.bodySemiBold },
  rail: { width: RAIL, alignItems: "center" },
  railLine: { position: "absolute", top: 0, bottom: 0, width: 2, backgroundColor: colors.border },
  railLineFirst: { top: 18 },
  railLineLast: { bottom: undefined, height: 18 },
  dot: {
    marginTop: 16,
    width: DOT,
    height: DOT,
    borderRadius: DOT / 2,
    borderWidth: 3,
    shadowOpacity: 0.45,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 0 },
  },
  card: {
    flex: 1,
    marginLeft: 8,
    marginBottom: 12,
    backgroundColor: colors.surface,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.borderLight,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  cardRead: { backgroundColor: "#FBFCFE" },
  pressed: { opacity: 0.9 },
  typeRow: { flexDirection: "row", alignItems: "center", gap: 5, marginBottom: 4 },
  typeLabel: { fontFamily: fontFamily.bodyBold, fontSize: 11, letterSpacing: 0.6, textTransform: "uppercase" },
  newTag: {
    marginLeft: "auto",
    fontFamily: fontFamily.bodySemiBold,
    fontSize: 10.5,
    color: colors.primary,
    backgroundColor: colors.primarySoft,
    borderRadius: 999,
    paddingHorizontal: 7,
    paddingVertical: 2,
    overflow: "hidden",
  },
  title: { fontFamily: fontFamily.bodyBold, fontSize: 15, lineHeight: 20, color: colors.ink },
  titleRead: { fontFamily: fontFamily.bodySemiBold, color: colors.inkSecondary },
  body: { fontFamily: fontFamily.body, fontSize: 13, lineHeight: 18, color: colors.inkSecondary, marginTop: 3 },
  actionRow: { flexDirection: "row", alignItems: "center", gap: 5, marginTop: 10 },
  actionText: { fontFamily: fontFamily.bodySemiBold, fontSize: 13 },
  infoChip: { alignSelf: "flex-start", borderRadius: 999, paddingHorizontal: 9, paddingVertical: 3, marginTop: 10 },
  infoText: { fontFamily: fontFamily.bodySemiBold, fontSize: 11.5 },
});
