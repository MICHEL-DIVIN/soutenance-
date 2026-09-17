import { useState } from "react";
import { Platform, StyleSheet, Text, TextInput, TextInputProps, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { IoniconName } from "@/data/subjects";
import { colors } from "@/theme/colors";
import { radius } from "@/theme/layout";
import { fontFamily } from "@/theme/typography";

// Recette de components/ui/AppInput.tsx (BILINKS-MOBILE) : label au-dessus,
// coquille grise dont la bordure passe au bleu au focus, icône à gauche.
type Props = TextInputProps & { label: string; error?: string; icon?: IoniconName };

export function Input({ label, error, icon, style, onFocus, onBlur, multiline, ...rest }: Props) {
  const [focused, setFocused] = useState(false);
  const accent = error ? colors.danger : focused ? colors.primary : colors.inkMuted;

  return (
    <View style={styles.wrap}>
      <Text style={[styles.label, (focused || error) && { color: accent }]}>{label}</Text>
      <View
        style={[
          styles.shell,
          multiline && styles.shellMultiline,
          focused && !error && styles.shellFocused,
          error && styles.shellError,
        ]}
      >
        {icon && <Ionicons name={icon} size={19} color={accent} style={multiline ? styles.iconTop : undefined} />}
        <TextInput
          style={[styles.input, multiline && styles.inputMultiline, style]}
          placeholderTextColor={colors.inkMuted}
          multiline={multiline}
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
      </View>
      {error ? <Text style={styles.error}>{error}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { width: "100%", marginBottom: 16 },
  label: { fontFamily: fontFamily.bodySemiBold, fontSize: 13.5, color: colors.inkSecondary, marginBottom: 7 },
  shell: {
    minHeight: 54,
    borderRadius: radius.md,
    paddingHorizontal: 16,
    backgroundColor: colors.surfaceMuted,
    borderWidth: 1.5,
    borderColor: "transparent",
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  shellMultiline: { alignItems: "flex-start", paddingVertical: 12 },
  shellFocused: { borderColor: colors.primary, backgroundColor: colors.primarySoft },
  shellError: { borderColor: colors.danger },
  iconTop: { marginTop: 1 },
  input: {
    flex: 1,
    fontFamily: fontFamily.body,
    fontSize: 15.5,
    color: colors.ink,
    paddingVertical: 0,
    ...(Platform.OS === "web" ? ({ outlineStyle: "none" } as object) : null),
  },
  inputMultiline: { minHeight: 72, textAlignVertical: "top" },
  error: { fontFamily: fontFamily.bodyMedium, fontSize: 12, color: colors.danger, marginTop: 6 },
});
