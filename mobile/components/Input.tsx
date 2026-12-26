import { useEffect, useRef, useState } from "react";
import { useRendreChampVisible } from "@/lib/clavier";
import { Platform, Pressable, StyleSheet, Text, TextInput, TextInputProps, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { IoniconName } from "@/lib/icons";
import { colors } from "@/theme/colors";
import { radius } from "@/theme/layout";
import { fontFamily } from "@/theme/typography";

// Champ eduKa : libelle et saisie empiles, bordure de marque au focus, et
// un œil pour révéler le mot de passe sur les champs secureTextEntry.
type Props = TextInputProps & { label: string; error?: string; icon?: IoniconName };

export function Input({ label, error, icon, style, onFocus, onBlur, onContentSizeChange, multiline, secureTextEntry, ...rest }: Props) {
  const [focused, setFocused] = useState(false);
  const rendreChampVisible = useRendreChampVisible();
  const minuterie = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(minuterie.current), []);
  const [visible, setVisible] = useState(false);
  const accent = error ? colors.danger : focused ? colors.primary : colors.inkSecondary;
  const estMotDePasse = !!secureTextEntry;

  return (
    <View style={styles.wrap}>
      <View
        style={[
          styles.shell,
          multiline && styles.shellMultiline,
          focused && !error && styles.shellFocused,
          error && styles.shellError,
        ]}
      >
        {icon && <Ionicons name={icon} size={20} color={accent} style={multiline ? styles.iconTop : undefined} />}
        <View style={styles.textCol}>
          <Text style={[styles.label, (focused || error) && { color: accent }]} numberOfLines={2}>
            {label}
          </Text>
          <TextInput
            style={[styles.input, multiline && styles.inputMultiline, style]}
            placeholderTextColor={colors.inkMuted}
            multiline={multiline}
            secureTextEntry={estMotDePasse && !visible}
            onFocus={(e) => {
              setFocused(true);
              // clavier déjà ouvert (passage d'un champ à l'autre) : remonter ce champ s'il est dessous
              clearTimeout(minuterie.current);
              minuterie.current = setTimeout(rendreChampVisible, 120);
              onFocus?.(e);
            }}
            // champ multiligne qui s'allonge pendant la saisie : garder sa dernière ligne au-dessus du clavier
            onContentSizeChange={(e) => {
              if (multiline && focused) rendreChampVisible();
              onContentSizeChange?.(e);
            }}
            onBlur={(e) => {
              setFocused(false);
              onBlur?.(e);
            }}
            maxLength={secureTextEntry ? 128 : multiline ? 1000 : 120}
            {...rest}
          />
        </View>
        {estMotDePasse && (
          <Pressable
            onPress={() => setVisible((v) => !v)}
            hitSlop={10}
            accessibilityRole="button"
            accessibilityLabel={visible ? "Masquer le mot de passe" : "Afficher le mot de passe"}
          >
            <Ionicons name={visible ? "eye-outline" : "eye-off-outline"} size={20} color={colors.inkMuted} />
          </Pressable>
        )}
      </View>
      {error ? <Text style={styles.error}>{error}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { width: "100%", marginBottom: 16 },
  shell: {
    minHeight: 54,
    borderRadius: radius.lg,
    paddingHorizontal: 14,
    paddingVertical: 9,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  shellMultiline: { alignItems: "flex-start", paddingVertical: 12 },
  shellFocused: { borderColor: colors.primary, backgroundColor: colors.primarySoft },
  shellError: { borderColor: colors.danger },
  iconTop: { marginTop: 1 },
  textCol: { flex: 1, justifyContent: "center" },
  label: { fontFamily: fontFamily.bodySemiBold, fontSize: 13, color: colors.inkSecondary },
  input: {
    fontFamily: fontFamily.body,
    fontSize: 15,
    color: colors.ink,
    padding: 0,
    marginTop: 2,
    ...(Platform.OS === "web" ? ({ outlineStyle: "none" } as object) : null),
  },
  inputMultiline: { minHeight: 60, textAlignVertical: "top" },
  error: { fontFamily: fontFamily.bodyMedium, fontSize: 12, color: colors.danger, marginTop: 6 },
});
