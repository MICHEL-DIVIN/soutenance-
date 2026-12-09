import { useState } from "react";
import { ActivityIndicator, Platform, Pressable, StyleSheet, TextInput, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useVoiceSearch } from "@/lib/voice";
import { useRendreChampVisible } from "@/lib/clavier";
import { EduMic, EduSearch } from "@/components/EduIcons";
import { colors } from "@/theme/colors";
import { fontFamily } from "@/theme/typography";

// Recherche eduKa : champ rectangulaire aux angles doux (pas une pilule),
// loupe à point intégrée au texte, bordure qui passe au bleu au focus, et
// le micro dans un bouton carré bleu séparé à droite (vraie reconnaissance
// vocale, cf. lib/voice.ts).
export function SearchBar({
  value,
  onChangeText,
  placeholder = "Séance, matière, date…",
  accent = colors.primary,
}: {
  value: string;
  onChangeText: (v: string) => void;
  placeholder?: string;
  /** Couleur du bouton micro (suit la carte affichée sur l'accueil). */
  accent?: string;
}) {
  const { listening, start, stop } = useVoiceSearch(onChangeText);
  const [focused, setFocused] = useState(false);
  const rendreChampVisible = useRendreChampVisible();

  return (
    <View style={styles.row}>
      <View style={[styles.field, (focused || value.length > 0) && styles.fieldActive]}>
        <EduSearch size={20} color={focused || value.length > 0 ? colors.primary : colors.inkSecondary} />
        <TextInput
          value={value}
          onChangeText={onChangeText}
          placeholder={listening ? "Je vous écoute…" : placeholder}
          placeholderTextColor={colors.inkMuted}
          style={styles.input}
          returnKeyType="search"
          numberOfLines={1}
          editable={!listening}
          onFocus={() => {
            setFocused(true);
            setTimeout(rendreChampVisible, 120); // clavier déjà ouvert : remonter le champ s'il est dessous
          }}
          onBlur={() => setFocused(false)}
        />
        {value.length > 0 && (
          <Pressable onPress={() => onChangeText("")} hitSlop={8} accessibilityLabel="Effacer la recherche">
            <Ionicons name="close" size={18} color={colors.inkMuted} />
          </Pressable>
        )}
      </View>

      <Pressable
        onPress={() => (listening ? stop() : start())}
        accessibilityRole="button"
        accessibilityLabel={listening ? "Arrêter la recherche vocale" : "Rechercher à la voix"}
        style={({ pressed }) => [styles.mic, { backgroundColor: accent }, listening && styles.micListening, pressed && { opacity: 0.85 }]}
      >
        {listening ? <ActivityIndicator size="small" color={colors.white} /> : <EduMic size={21} color={colors.white} />}
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 10 },
  field: {
    flex: 1,
    height: 52,
    borderRadius: 16,
    backgroundColor: colors.surface,
    borderWidth: 1.5,
    borderColor: colors.borderLight,
    paddingHorizontal: 14,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  fieldActive: { borderColor: colors.primary },
  input: {
    flex: 1,
    alignSelf: "stretch",
    fontFamily: fontFamily.body,
    fontSize: 15,
    color: colors.ink,
    paddingVertical: 0,
    ...(Platform.OS === "android" ? { textAlignVertical: "center" as const, includeFontPadding: false } : null),
    ...(Platform.OS === "web" ? ({ outlineStyle: "none" } as object) : null),
  },
  mic: {
    width: 52,
    height: 52,
    borderRadius: 16,
    backgroundColor: colors.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  micListening: { backgroundColor: colors.danger },
});
