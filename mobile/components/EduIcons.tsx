import { Pressable, StyleSheet, View } from "react-native";
import Svg, { Circle, G, Path } from "react-native-svg";
import { colors } from "@/theme/colors";
import { shadowSoft } from "@/theme/layout";

// Flèches propres à eduKa, à la place des chevrons/flèches Ionicons standard.
// Elles reprennent le rail horaire de l'app : la flèche part d'un point
// (comme les points du rail de l'emploi du temps et des notifications) et
// finit par une pointe aux angles arrondis.

export function EduArrow({
  direction = "right",
  size = 20,
  color = colors.ink,
  strokeWidth = 2.3,
}: {
  direction?: "left" | "right";
  size?: number;
  color?: string;
  strokeWidth?: number;
}) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <G transform={direction === "left" ? "translate(24 0) scale(-1 1)" : undefined}>
        <Circle cx={2.9} cy={12} r={1.9} fill={color} />
        <Path d="M7.6 12H20" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" />
        <Path
          d="M14.2 6L20.1 11Q21.2 12 20.1 13L14.2 18"
          stroke={color}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </G>
    </Svg>
  );
}

/** Cloche eduKa : corps arrondi, battant en point (rappel du rail). */
export function EduBell({ size = 22, color = colors.ink }: { size?: number; color?: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M6 16.5V11a6 6 0 0 1 12 0v5.5l1.4 1.6H4.6L6 16.5Z"
        stroke={color}
        strokeWidth={2}
        strokeLinejoin="round"
      />
      <Path d="M12 3.2V5" stroke={color} strokeWidth={2} strokeLinecap="round" />
      <Circle cx={12} cy={21} r={1.8} fill={color} />
    </Svg>
  );
}

/** Loupe eduKa : cercle + manche terminé par un point. */
export function EduSearch({ size = 20, color = colors.ink }: { size?: number; color?: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Circle cx={10.5} cy={10.5} r={6.5} stroke={color} strokeWidth={2.2} />
      <Path d="M15.4 15.4L18.6 18.6" stroke={color} strokeWidth={2.2} strokeLinecap="round" />
      <Circle cx={20.3} cy={20.3} r={1.7} fill={color} />
    </Svg>
  );
}

/** Micro eduKa. */
export function EduMic({ size = 20, color = colors.ink }: { size?: number; color?: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path d="M9 7a3 3 0 0 1 6 0v4.5a3 3 0 0 1-6 0V7Z" stroke={color} strokeWidth={2} />
      <Path d="M5.8 11.2a6.2 6.2 0 0 0 12.4 0" stroke={color} strokeWidth={2} strokeLinecap="round" />
      <Circle cx={12} cy={20.4} r={1.6} fill={color} />
    </Svg>
  );
}

/** Pastille "aller vers" en bout de ligne cliquable (remplace le chevron ›). */
export function GoBadge({ tone = "muted" }: { tone?: "muted" | "primary" }) {
  const primary = tone === "primary";
  return (
    <View style={[styles.go, { backgroundColor: primary ? colors.primary : colors.surfaceMuted }]}>
      <EduArrow size={17} strokeWidth={2.4} color={primary ? colors.white : colors.inkSecondary} />
    </View>
  );
}

/** Bouton retour eduKa : rond blanc flottant, flèche à point. */
export function BackButton({ onPress, label = "Retour" }: { onPress: () => void; label?: string }) {
  return (
    <Pressable
      onPress={onPress}
      hitSlop={10}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [styles.back, shadowSoft, pressed && styles.pressed]}
    >
      <EduArrow direction="left" size={25} color={colors.ink} strokeWidth={2.2} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  go: { width: 30, height: 30, borderRadius: 15, alignItems: "center", justifyContent: "center" },
  back: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.surface,
    alignItems: "center",
    justifyContent: "center",
  },
  pressed: { opacity: 0.85, transform: [{ scale: 0.95 }] },
});
