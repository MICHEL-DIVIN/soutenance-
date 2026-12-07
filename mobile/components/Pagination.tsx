import { Pressable, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { colors } from "@/theme/colors";
import { fontFamily } from "@/theme/typography";

/** Numéros à afficher : la première et la dernière page, la page courante et ses voisines, « … » dans les trous. */
function numeros(page: number, total: number): (number | "…")[] {
  if (total <= 5) return Array.from({ length: total }, (_, i) => i);
  const gardes = [...new Set([0, page - 1, page, page + 1, total - 1])].filter((n) => n >= 0 && n < total).sort((a, b) => a - b);
  const sortie: (number | "…")[] = [];
  gardes.forEach((n, i) => {
    if (i > 0 && n - gardes[i - 1] > 1) sortie.push("…");
    sortie.push(n);
  });
  return sortie;
}

/**
 * Pagination en pilule : flèches précédent / suivant et numéros de pages, la page courante en vert plein.
 * `page` commence à 0.
 */
export function Pagination({ page, total, onChange }: { page: number; total: number; onChange: (page: number) => void }) {
  if (total <= 1) return null;
  return (
    <View style={styles.conteneur} accessibilityRole="toolbar">
      <Fleche sens="precedent" desactive={page === 0} onPress={() => onChange(page - 1)} />
      <View style={styles.numeros}>
        {numeros(page, total).map((n, i) =>
          n === "…" ? (
            <Text key={`t${i}`} style={styles.trou}>
              …
            </Text>
          ) : (
            <Pressable
              key={n}
              onPress={() => onChange(n)}
              accessibilityRole="button"
              accessibilityLabel={`Page ${n + 1}`}
              accessibilityState={{ selected: n === page }}
              style={[styles.numero, n === page && styles.numeroActif]}
            >
              <Text style={[styles.numeroTexte, n === page && styles.numeroTexteActif]}>{n + 1}</Text>
            </Pressable>
          )
        )}
      </View>
      <Fleche sens="suivant" desactive={page === total - 1} onPress={() => onChange(page + 1)} />
    </View>
  );
}

/** Flèche ronde partagée avec la vue livre : verte quand on peut tourner la page, grise sinon. */
export function Fleche({ sens, desactive, onPress }: { sens: "precedent" | "suivant"; desactive: boolean; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      disabled={desactive}
      accessibilityRole="button"
      accessibilityLabel={sens === "precedent" ? "Page précédente" : "Page suivante"}
      style={({ pressed }) => [styles.fleche, desactive && styles.flecheOff, pressed && { opacity: 0.8 }]}
    >
      <Ionicons name={sens === "precedent" ? "chevron-back" : "chevron-forward"} size={18} color={desactive ? colors.inkMuted : colors.white} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  conteneur: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", alignSelf: "center", backgroundColor: colors.surfaceMuted, borderRadius: 28, padding: 5, gap: 6 },
  numeros: { flexDirection: "row", alignItems: "center", gap: 2 },
  numero: { minWidth: 36, height: 36, borderRadius: 18, paddingHorizontal: 6, alignItems: "center", justifyContent: "center" },
  numeroActif: { backgroundColor: colors.primary },
  numeroTexte: { fontFamily: fontFamily.bodyMedium, fontSize: 14, color: colors.inkSecondary, fontVariant: ["tabular-nums"] },
  numeroTexteActif: { fontFamily: fontFamily.bodySemiBold, color: colors.white },
  trou: { width: 20, textAlign: "center", fontFamily: fontFamily.bodyMedium, color: colors.inkMuted },
  fleche: { width: 36, height: 36, borderRadius: 18, backgroundColor: colors.primary, alignItems: "center", justifyContent: "center" },
  flecheOff: { backgroundColor: colors.surface },
});
