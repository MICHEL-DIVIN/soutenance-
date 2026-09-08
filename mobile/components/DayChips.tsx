import { Pressable, ScrollView, StyleSheet, Text } from "react-native";
import { colors } from "@/theme/colors";
import { radius } from "@/theme/layout";
import { fontFamily, fontSize } from "@/theme/typography";
import { dayLabels } from "@/data/timetable";

// Même recette que la rangée de chips catégorie de GestionBiblio (pilules
// blanches bordées, scroll horizontal) — ici pour filtrer les séances par
// jour plutôt que par thème de lecture, seul filtre qui a un sens réel sur
// un emploi du temps hebdomadaire à une seule classe. La pilule active a
// une lueur colorée (surbrillance), et chaque pilule réagit visiblement au
// toucher — l'absence de ces deux retours faisait paraître l'écran figé.
export function DayChips({
  selected,
  onSelect,
}: {
  selected: number;
  onSelect: (day: number) => void;
}) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
      {dayLabels.map((label, day) => {
        const active = day === selected;
        return (
          <Pressable
            key={label}
            onPress={() => onSelect(day)}
            style={({ pressed }) => [
              styles.chip,
              active && styles.chipActive,
              pressed && styles.pressed,
            ]}
          >
            <Text style={[styles.chipText, active && styles.chipTextActive]}>{label}</Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  row: { gap: 8, paddingRight: 4 },
  chip: {
    paddingHorizontal: 16,
    paddingVertical: 9,
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  chipActive: {
    backgroundColor: colors.accent,
    borderColor: colors.accent,
    shadowColor: colors.accent,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.35,
    shadowRadius: 8,
    elevation: 4,
  },
  pressed: { opacity: 0.85, transform: [{ scale: 0.97 }] },
  chipText: { fontFamily: fontFamily.bodyMedium, fontSize: fontSize.sm, color: colors.inkMuted },
  chipTextActive: { color: colors.white, fontFamily: fontFamily.bodySemiBold },
});
