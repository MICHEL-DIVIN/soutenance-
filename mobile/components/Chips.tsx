import { useRef } from "react";
import { Pressable, ScrollView, StyleSheet, Text } from "react-native";
import { colors } from "@/theme/colors";
import { radius, SCREEN_PADDING } from "@/theme/layout";
import { fontFamily } from "@/theme/typography";

// Rangée de pilules blanches défilante (CategoryChip de BILINKS-MOBILE) ;
// la pilule active passe en bleu plein avec une lueur.
export function Chips<T extends string>({
  options,
  selected,
  onSelect,
  bleed = true,
}: {
  options: { value: T; label: string }[];
  selected: T;
  onSelect: (value: T) => void;
  /** Déborde jusqu'aux bords de l'écran (défilement bord à bord). */
  bleed?: boolean;
}) {
  const scrollRef = useRef<ScrollView>(null);
  // Au premier affichage, amène la pilule sélectionnée à l'écran (ex. "S1",
  // en fin de rangée, sinon invisible sur un téléphone étroit).
  const didScroll = useRef(false);

  return (
    <ScrollView
      ref={scrollRef}
      horizontal
      showsHorizontalScrollIndicator={false}
      style={bleed && styles.bleed}
      contentContainerStyle={[styles.row, bleed && styles.rowBleed]}
    >
      {options.map((o) => {
        const active = o.value === selected;
        return (
          <Pressable
            key={o.value}
            onLayout={(e) => {
              if (!active || didScroll.current) return;
              didScroll.current = true;
              const { x } = e.nativeEvent.layout;
              if (x > 120) scrollRef.current?.scrollTo({ x: x - 60, animated: false });
            }}
            onPress={() => onSelect(o.value)}
            accessibilityRole="button"
            accessibilityState={{ selected: active }}
            style={({ pressed }) => [styles.chip, active && styles.chipActive, pressed && styles.pressed]}
          >
            <Text style={[styles.text, active && styles.textActive]}>{o.label}</Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  bleed: { marginHorizontal: -SCREEN_PADDING },
  row: { gap: 8, paddingVertical: 2 },
  rowBleed: { paddingHorizontal: SCREEN_PADDING },
  // Recette exacte de components/ui/CategoryChip.tsx (BILINKS-MOBILE).
  chip: {
    paddingHorizontal: 16,
    paddingVertical: 9,
    borderRadius: radius.pill,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: "#F1F5F9",
  },
  chipActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  pressed: { opacity: 0.88 },
  text: { fontFamily: fontFamily.bodyMedium, fontSize: 13, color: "#64748B" },
  textActive: { color: colors.white },
});
