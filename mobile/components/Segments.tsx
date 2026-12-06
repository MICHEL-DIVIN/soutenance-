import { Pressable, StyleSheet, Text, View } from "react-native";
import { colors } from "@/theme/colors";
import { fontFamily } from "@/theme/typography";

/**
 * Filtre à choix unique pour peu d'options (2 à 3) : un conteneur gris en pilule, le segment actif en vert plein avec
 * un texte blanc. Pour une liste longue ou variable, on garde les pastilles défilantes (`Chips`).
 */
export function Segments<T extends string>({
  options,
  selected,
  onSelect,
}: {
  options: { value: T; label: string }[];
  selected: T;
  onSelect: (value: T) => void;
}) {
  return (
    <View style={styles.conteneur} accessibilityRole="tablist">
      {options.map((o) => {
        const actif = o.value === selected;
        return (
          <Pressable key={o.value} onPress={() => onSelect(o.value)} accessibilityRole="tab" accessibilityState={{ selected: actif }} style={[styles.segment, actif && styles.segmentActif]}>
            {/* Un libellé un peu long (« Contestées (12) ») se réduit légèrement plutôt que de se tronquer. */}
            <Text style={[styles.texte, actif && styles.texteActif]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.85}>
              {o.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  conteneur: { flexDirection: "row", backgroundColor: colors.surfaceMuted, borderRadius: 28, padding: 5, gap: 4 },
  segment: { flex: 1, height: 42, borderRadius: 23, alignItems: "center", justifyContent: "center", paddingHorizontal: 6 },
  segmentActif: { backgroundColor: colors.primary },
  texte: { fontFamily: fontFamily.bodyMedium, fontSize: 13, color: colors.inkSecondary },
  texteActif: { fontFamily: fontFamily.bodySemiBold, color: colors.white },
});
