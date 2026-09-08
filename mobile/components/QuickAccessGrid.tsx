import { Pressable, StyleSheet, Text, View } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { LucideIcon } from "lucide-react-native";
import { colors } from "@/theme/colors";
import { radius, shadowCard } from "@/theme/layout";
import { fontFamily } from "@/theme/typography";

export type QuickAccessItem = {
  id: string;
  label: string;
  icon: LucideIcon;
  onPress: () => void;
  gradient: readonly [string, string];
  iconColor: string;
};

// Même recette que components/home/CategoryGrid.tsx dans GestionBiblio :
// grille de cellules bordées, icône dans un cercle dégradé, libellé dessous.
// Chaque tuile a sa propre teinte (comme leurs catégories) plutôt qu'un vert
// unique répété six fois — c'est ce qui donnait l'impression de grille plate.
export function QuickAccessGrid({ items }: { items: QuickAccessItem[] }) {
  return (
    <View style={styles.grid}>
      {items.map((item) => {
        const Icon = item.icon;
        return (
          <Pressable
            key={item.id}
            onPress={item.onPress}
            style={({ pressed }) => [styles.cell, shadowCard, pressed && styles.cellPressed]}
          >
            <LinearGradient colors={item.gradient} style={styles.iconCircle}>
              <Icon size={22} color={item.iconColor} />
            </LinearGradient>
            <Text style={styles.label} numberOfLines={2}>
              {item.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  cell: {
    width: "31%",
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    paddingVertical: 14,
    paddingHorizontal: 6,
    alignItems: "center",
    gap: 10,
  },
  cellPressed: { opacity: 0.92, transform: [{ scale: 0.98 }] },
  iconCircle: { width: 48, height: 48, borderRadius: 24, alignItems: "center", justifyContent: "center" },
  label: { fontFamily: fontFamily.bodyMedium, fontSize: 12, color: colors.ink, textAlign: "center" },
});
