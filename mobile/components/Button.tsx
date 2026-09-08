import { ActivityIndicator, Pressable, StyleSheet, Text, ViewStyle } from "react-native";
import { colors } from "@/theme/colors";
import { radius, shadowFloat } from "@/theme/layout";
import { fontFamily, fontSize } from "@/theme/typography";

// Même recette que components/ui/AppButton.tsx dans GestionBiblio : hauteur
// fixe, radius "md" (14), remplissage plein + ombre colorée pour le variant
// principal, contour pour le secondaire.
type Props = {
  label: string;
  onPress?: () => void;
  variant?: "primary" | "outline";
  tone?: "accent" | "danger";
  loading?: boolean;
  disabled?: boolean;
  style?: ViewStyle;
};

export function Button({
  label,
  onPress,
  variant = "primary",
  tone = "accent",
  loading,
  disabled,
  style,
}: Props) {
  const isPrimary = variant === "primary";
  const toneColor = tone === "danger" ? colors.danger : colors.accent;
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled || loading}
      accessibilityRole="button"
      style={({ pressed }) => [
        styles.base,
        isPrimary ? { backgroundColor: toneColor } : { borderWidth: 1.5, borderColor: toneColor },
        isPrimary && tone === "accent" && shadowFloat,
        pressed && styles.pressed,
        (disabled || loading) && styles.disabled,
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={isPrimary ? colors.white : toneColor} />
      ) : (
        <Text style={[styles.label, { color: isPrimary ? colors.white : toneColor }]}>{label}</Text>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    height: 52,
    borderRadius: radius.md,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 16,
  },
  pressed: { opacity: 0.92, transform: [{ scale: 0.98 }] },
  disabled: { opacity: 0.5 },
  label: { fontFamily: fontFamily.bodySemiBold, fontSize: fontSize.base },
});
