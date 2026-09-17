import { StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { IoniconName } from "@/data/subjects";
import { colors } from "@/theme/colors";
import { radius, shadowSoft } from "@/theme/layout";
import { fontFamily } from "@/theme/typography";

export function EmptyState({ icon, title, text }: { icon: IoniconName; title: string; text?: string }) {
  return (
    <View style={[styles.card, shadowSoft]}>
      <View style={styles.iconWrap}>
        <Ionicons name={icon} size={24} color={colors.primary} />
      </View>
      <Text style={styles.title}>{title}</Text>
      {text && <Text style={styles.text}>{text}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.surface, borderRadius: radius.lg, padding: 22, alignItems: "center" },
  iconWrap: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: colors.primarySoft,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 10,
  },
  title: { fontFamily: fontFamily.bodySemiBold, fontSize: 15, color: colors.ink, textAlign: "center" },
  text: { fontFamily: fontFamily.body, fontSize: 13, color: colors.inkMuted, textAlign: "center", marginTop: 4, lineHeight: 19 },
});
