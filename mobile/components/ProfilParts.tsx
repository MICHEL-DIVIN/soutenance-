import { ReactNode } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { GoBadge } from "@/components/EduIcons";
import type { IoniconName } from "@/lib/icons";
import { colors } from "@/theme/colors";
import { radius, shadowCard } from "@/theme/layout";
import { fontFamily } from "@/theme/typography";

// Briques de l'écran Profil, communes à l'étudiant et à l'enseignant :
// rangée de stats, groupes de lignes (informations / menu) avec leur titre.

export function Stat({ value, label, icon, tone }: { value: string; label: string; icon: IoniconName; tone: string }) {
  return (
    <View style={[styles.stat, shadowCard]}>
      <Ionicons name={icon} size={18} color={tone} />
      <Text style={styles.statValue}>{value}</Text>
      <Text style={styles.statLabel} numberOfLines={1}>
        {label}
      </Text>
    </View>
  );
}

export function GroupTitle({ children }: { children: string }) {
  return <Text style={styles.groupTitle}>{children}</Text>;
}

export function GroupCard({ children }: { children: ReactNode }) {
  return <View style={[styles.card, shadowCard]}>{children}</View>;
}

export function InfoRow({ icon, label, value, last }: { icon: IoniconName; label: string; value: string; last?: boolean }) {
  return (
    <View style={[styles.row, !last && styles.rowBorder]}>
      <View style={styles.rowIcon}>
        <Ionicons name={icon} size={19} color={colors.primary} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={styles.infoLabel}>{label}</Text>
        <Text style={styles.infoValue}>{value}</Text>
      </View>
    </View>
  );
}

export function MenuRow({ icon, label, onPress, badge, last }: { icon: IoniconName; label: string; onPress: () => void; badge?: string; last?: boolean }) {
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [styles.row, !last && styles.rowBorder, pressed && { opacity: 0.6 }]}>
      <View style={styles.rowIcon}>
        <Ionicons name={icon} size={19} color={colors.primary} />
      </View>
      <Text style={styles.menuLabel}>{label}</Text>
      {badge && (
        <View style={styles.badge}>
          <Text style={styles.badgeText}>{badge}</Text>
        </View>
      )}
      <GoBadge />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  // Fine bordure : détache les trois cartes du fond sans alourdir l'ombre.
  stat: { flex: 1, backgroundColor: colors.surface, borderRadius: radius.lg, padding: 12, gap: 4, borderWidth: 1, borderColor: colors.border },
  statValue: { fontFamily: fontFamily.bodyBold, fontSize: 20, color: colors.ink, marginTop: 2 },
  statLabel: { fontFamily: fontFamily.body, fontSize: 11.5, color: colors.inkMuted },
  groupTitle: {
    fontFamily: fontFamily.bodySemiBold,
    fontSize: 13,
    color: colors.inkMuted,
    textTransform: "uppercase",
    letterSpacing: 0.6,
    marginTop: 24,
    marginBottom: 10,
    marginLeft: 4,
  },
  card: { backgroundColor: colors.surface, borderRadius: radius.xl, paddingHorizontal: 16 },
  row: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 13 },
  rowBorder: { borderBottomWidth: 1, borderBottomColor: colors.line },
  rowIcon: { width: 40, height: 40, borderRadius: 12, backgroundColor: colors.primarySoft, alignItems: "center", justifyContent: "center" },
  infoLabel: { fontFamily: fontFamily.body, fontSize: 12.5, color: colors.inkMuted },
  infoValue: { fontFamily: fontFamily.bodyMedium, fontSize: 15, color: colors.ink, marginTop: 1 },
  menuLabel: { flex: 1, fontFamily: fontFamily.bodyMedium, fontSize: 15, color: colors.ink },
  badge: { backgroundColor: colors.danger, borderRadius: radius.full, minWidth: 22, paddingHorizontal: 6, paddingVertical: 2, alignItems: "center" },
  badgeText: { fontFamily: fontFamily.bodyBold, fontSize: 11.5, color: colors.white },
});
