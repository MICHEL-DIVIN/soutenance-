import { Pressable, StyleSheet, TextInput, View } from "react-native";
import { Search, X } from "lucide-react-native";
import { colors } from "@/theme/colors";
import { radius, shadowSoft } from "@/theme/layout";
import { fontFamily, fontSize } from "@/theme/typography";

// Même recette que components/home/SearchBar.tsx dans GestionBiblio, mais
// réellement fonctionnelle ici (filtre en direct les séances de l'étudiant,
// cf. app/(tabs)/accueil.tsx) plutôt qu'un déclencheur vers un écran de
// recherche séparé qu'on n'a pas.
export function SearchBar({
  value,
  onChangeText,
  placeholder = "Rechercher une séance, un enseignant...",
}: {
  value: string;
  onChangeText: (v: string) => void;
  placeholder?: string;
}) {
  return (
    <View style={[styles.shell, shadowSoft]}>
      <Search size={18} color={colors.accent} />
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={colors.inkMuted}
        style={styles.input}
      />
      {value.length > 0 && (
        <Pressable onPress={() => onChangeText("")} hitSlop={8}>
          <X size={16} color={colors.inkMuted} />
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  shell: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    backgroundColor: colors.surface,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 16,
    height: 50,
  },
  input: { flex: 1, fontFamily: fontFamily.body, fontSize: fontSize.sm, color: colors.ink },
});
