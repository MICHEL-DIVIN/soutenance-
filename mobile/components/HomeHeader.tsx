import { Pressable, StyleSheet, Text, View } from "react-native";
import { Bell } from "lucide-react-native";
import { Student } from "@/data/students";
import { colors } from "@/theme/colors";
import { fontFamily, fontSize } from "@/theme/typography";

// Même recette que components/home/HomeHeader.tsx dans GestionBiblio :
// avatar + salutation à gauche, cloche de notification (pastille si non lu)
// à droite.
export function HomeHeader({
  student,
  unreadCount,
  onPressNotif,
}: {
  student: Student;
  unreadCount: number;
  onPressNotif: () => void;
}) {
  const initials = student.name
    .split(" ")
    .map((p) => p[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();
  const firstName = student.name.split(" ")[0];

  return (
    <View style={styles.row}>
      <View style={styles.avatar}>
        <Text style={styles.avatarText}>{initials}</Text>
      </View>
      <View style={styles.greetingBlock}>
        <Text style={styles.greeting}>
          Bonjour, <Text style={styles.name}>{firstName}</Text>
        </Text>
      </View>
      <Pressable
        onPress={onPressNotif}
        style={styles.notifBtn}
        hitSlop={10}
        accessibilityRole="button"
        accessibilityLabel="Notifications"
      >
        <Bell size={20} color={colors.ink} />
        {unreadCount > 0 && <View style={styles.badge} />}
      </Pressable>
    </View>
  );
}

const AVATAR = 44;
const NOTIF = 44;

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 12, marginBottom: 16 },
  avatar: {
    width: AVATAR,
    height: AVATAR,
    borderRadius: AVATAR / 2,
    backgroundColor: colors.accentSoft,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarText: { fontFamily: fontFamily.bodyBold, fontSize: fontSize.base, color: colors.accent },
  greetingBlock: { flex: 1 },
  greeting: { fontFamily: fontFamily.body, fontSize: fontSize.lg, color: colors.inkMuted },
  name: { fontFamily: fontFamily.bodyBold, color: colors.ink },
  notifBtn: {
    width: NOTIF,
    height: NOTIF,
    borderRadius: 14,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: "center",
    justifyContent: "center",
  },
  badge: {
    position: "absolute",
    top: 9,
    right: 9,
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: colors.danger,
    borderWidth: 1.5,
    borderColor: colors.surface,
  },
});
