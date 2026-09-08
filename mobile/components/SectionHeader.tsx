import { Pressable, StyleSheet, Text, View } from "react-native";
import { colors } from "@/theme/colors";
import { fontFamily, fontSize } from "@/theme/typography";

// Même recette que components/ui/SectionHeader.tsx dans GestionBiblio :
// titre en gras + lien "Voir tout" optionnel aligné à droite.
export function SectionHeader({
  title,
  onVoirTout,
  voirToutLabel = "Voir tout",
}: {
  title: string;
  onVoirTout?: () => void;
  voirToutLabel?: string;
}) {
  return (
    <View style={styles.row}>
      <Text style={styles.title}>{title}</Text>
      {onVoirTout && (
        <Pressable onPress={onVoirTout} hitSlop={8}>
          <Text style={styles.link}>{voirToutLabel}</Text>
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 12 },
  title: { fontFamily: fontFamily.bodyBold, fontSize: fontSize.lg, color: colors.ink },
  link: { fontFamily: fontFamily.bodySemiBold, fontSize: fontSize.sm, color: colors.accent },
});
