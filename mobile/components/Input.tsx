import { useState } from "react";
import { StyleSheet, Text, TextInput, TextInputProps, View } from "react-native";
import { colors } from "@/theme/colors";
import { radius } from "@/theme/layout";
import { fontFamily, fontSize } from "@/theme/typography";

// Même recette que components/ui/AppInput.tsx dans GestionBiblio : label
// au-dessus, coquille avec fond neutre, bordure transparente qui se teinte
// à l'accent au focus, message d'erreur sous le champ.
type Props = TextInputProps & { label: string; error?: string };

export function Input({ label, error, style, onFocus, onBlur, ...rest }: Props) {
  const [focused, setFocused] = useState(false);

  return (
    <View style={styles.wrap}>
      <Text style={[styles.label, error ? styles.labelError : focused && styles.labelFocused]}>{label}</Text>
      <TextInput
        style={[
          styles.input,
          focused && !error && styles.inputFocused,
          error && styles.inputError,
          style,
        ]}
        placeholderTextColor={colors.inkMuted}
        onFocus={(e) => {
          setFocused(true);
          onFocus?.(e);
        }}
        onBlur={(e) => {
          setFocused(false);
          onBlur?.(e);
        }}
        {...rest}
      />
      {error ? <Text style={styles.error}>{error}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { width: "100%", marginBottom: 16 },
  label: {
    fontFamily: fontFamily.bodySemiBold,
    fontSize: fontSize.sm,
    color: colors.inkMuted,
    marginBottom: 6,
  },
  labelFocused: { color: colors.accent },
  labelError: { color: colors.danger },
  input: {
    minHeight: 52,
    borderRadius: radius.md,
    paddingHorizontal: 16,
    backgroundColor: colors.surfaceMuted,
    borderWidth: 1.5,
    borderColor: "transparent",
    fontFamily: fontFamily.body,
    fontSize: fontSize.base,
    color: colors.ink,
  },
  inputFocused: { borderColor: colors.accent, backgroundColor: colors.accentSoft },
  inputError: { borderColor: colors.danger },
  error: { fontFamily: fontFamily.bodyMedium, fontSize: fontSize.xs, color: colors.danger, marginTop: 6 },
});
