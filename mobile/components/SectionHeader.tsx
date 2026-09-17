import { Pressable, StyleSheet, Text, View } from "react-native";
import { colors } from "@/theme/colors";
import { fontFamily } from "@/theme/typography";

// Titre de section en gras + lien "Voir tout" (ui/SectionHeader de BILINKS-MOBILE).
export function SectionHeader({
  title,
  actionLabel = "Voir tout",
  onAction,
}: {
  title: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  return (
    <View style={styles.row}>
      <Text style={styles.title}>{title}</Text>
      {onAction && (
        <Pressable onPress={onAction} hitSlop={8}>
          <Text style={styles.link}>{actionLabel}</Text>
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 12 },
  title: { fontFamily: fontFamily.bodyBold, fontSize: 18, color: colors.ink, letterSpacing: -0.3 },
  link: { fontFamily: fontFamily.bodySemiBold, fontSize: 14, color: colors.primary },
});
