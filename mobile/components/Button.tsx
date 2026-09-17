import { ActivityIndicator, Pressable, StyleSheet, Text, View, ViewStyle } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { IoniconName } from "@/data/subjects";
import { colors } from "@/theme/colors";
import { radius, shadowFloat } from "@/theme/layout";
import { fontFamily } from "@/theme/typography";

// Recette de components/ui/AppButton.tsx (BILINKS-MOBILE) : 54 px, plein
// bleu avec lueur, ou contour ; ton "danger" pour les actions destructives.
type Props = {
  label: string;
  onPress?: () => void;
  variant?: "primary" | "outline" | "soft";
  tone?: "primary" | "danger";
  icon?: IoniconName;
  loading?: boolean;
  disabled?: boolean;
  style?: ViewStyle;
};

export function Button({ label, onPress, variant = "primary", tone = "primary", icon, loading, disabled, style }: Props) {
  const toneColor = tone === "danger" ? colors.danger : colors.primary;
  const fg = variant === "primary" ? colors.white : toneColor;
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled || loading}
      accessibilityRole="button"
      style={({ pressed }) => [
        styles.base,
        variant === "primary" && [{ backgroundColor: toneColor }, tone === "primary" && shadowFloat],
        variant === "outline" && { borderWidth: 1.5, borderColor: toneColor, backgroundColor: colors.surface },
        variant === "soft" && { backgroundColor: tone === "danger" ? colors.dangerSoft : colors.primarySoft },
        pressed && styles.pressed,
        (disabled || loading) && styles.disabled,
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={fg} />
      ) : (
        <View style={styles.content}>
          {icon && <Ionicons name={icon} size={19} color={fg} />}
          <Text style={[styles.label, { color: fg }]}>{label}</Text>
        </View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: { height: 54, borderRadius: radius.md, alignItems: "center", justifyContent: "center", paddingHorizontal: 18 },
  content: { flexDirection: "row", alignItems: "center", gap: 8 },
  pressed: { opacity: 0.92, transform: [{ scale: 0.98 }] },
  disabled: { opacity: 0.5 },
  label: { fontFamily: fontFamily.bodySemiBold, fontSize: 16 },
});
