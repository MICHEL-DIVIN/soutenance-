import { Pressable, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { iconeUE, teintesUE } from "@/lib/subjectVisuals";
import { colors, tints } from "@/theme/colors";
import { radius } from "@/theme/layout";
import { fontFamily } from "@/theme/typography";

export type UERate = { ue: { code: string; nom: string }; rate: number | null };

/** ≥95 % vert, 80-94 % bleu, en dessous orange - code couleur de la maquette. */
export function rateTone(rate: number | null) {
  if (rate === null) return { bg: colors.surfaceMuted, fg: colors.inkMuted, bar: colors.border };
  if (rate >= 95) return { bg: colors.successSoft, fg: colors.successInk, bar: colors.success };
  if (rate >= 80) return { bg: colors.primarySoftStrong, fg: colors.primaryDark, bar: colors.primary };
  return { bg: colors.warningSoft, fg: colors.warningInk, bar: colors.warning };
}

const COLONNES = 3;

// Grille "Mes matières" / "Mes UE" : 3 colonnes de cartes blanches ; chaque matière a sa couleur (disque, icône et
// jauge), pour la reconnaître d'un coup d'œil ; son nom, puis son code en petit ; le taux de présence du semestre en
// pastille (vert, bleu ou orange selon le taux) et en jauge. Une légende sous la grille dit ce que signifie le %.
export function SubjectGrid({
  items,
  onPress,
  selection,
  legende = "Pourcentage : taux de présence ce semestre. Touchez une matière pour le détail.",
}: {
  items: UERate[];
  onPress: (ue: { code: string; nom: string }) => void;
  /** Code de l'UE mise en avant (filtre en cours), entourée de sa couleur. */
  selection?: string;
  legende?: string;
}) {
  const teintes = teintesUE(items.map((i) => i.ue.code));
  return (
    <View style={styles.grid}>
      {items.map(({ ue, rate }) => {
        const tone = rateTone(rate);
        const teinte = tints[teintes.get(ue.code) ?? "green"];
        return (
          <Pressable
            key={ue.code}
            onPress={() => onPress(ue)}
            accessibilityRole="button"
            accessibilityLabel={`${ue.nom}, ${rate === null ? "aucune séance" : `${rate} % de présence`}`}
            accessibilityState={{ selected: selection === ue.code }}
            style={({ pressed }) => [styles.cell, selection === ue.code && { borderColor: teinte.fg, borderWidth: 2 }, pressed && styles.pressed]}
          >
            <View style={styles.iconArea}>
              <View style={[styles.circle, { backgroundColor: teinte.bg }]}>
                <Ionicons name={iconeUE(ue.code, ue.nom)} size={24} color={teinte.fg} />
              </View>
              <View style={[styles.rate, { backgroundColor: tone.bg }]}>
                <Text style={[styles.rateText, { color: tone.fg }]}>{rate === null ? "-" : `${rate}%`}</Text>
              </View>
            </View>
            {/* Android coupe un mot trop long au milieu ("Algorithmiqu/e") :
                on réduit plutôt la police pour qu'il tienne entier. */}
            <Text style={styles.label} numberOfLines={3} adjustsFontSizeToFit minimumFontScale={0.8} textBreakStrategy="simple">
              {ue.nom}
            </Text>
            <Text style={styles.code} numberOfLines={1}>
              {ue.code}
            </Text>
            <View style={styles.jauge}>
              <View style={[styles.jaugeRemplie, { width: `${rate ?? 0}%`, backgroundColor: teinte.fg }]} />
            </View>
          </Pressable>
        );
      })}
      {/* Dernière rangée incomplète : des cases vides gardent les cartes à gauche, au même écart que les autres. */}
      {Array.from({ length: (COLONNES - (items.length % COLONNES)) % COLONNES }, (_, i) => (
        <View key={`vide-${i}`} style={styles.vide} />
      ))}
      {!!legende && <Text style={styles.legende}>{legende}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  // Cellule blanche bordée, ombre très légère, bordure bleue à l'appui.
  grid: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", rowGap: 10 },
  cell: {
    width: "31.5%",
    minHeight: 148,
    backgroundColor: colors.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#F1F5F9",
    shadowColor: "#0F172A",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 6,
    elevation: 2,
    paddingTop: 14,
    paddingBottom: 12,
    paddingHorizontal: 4,
    alignItems: "center",
  },
  vide: { width: "31.5%" },
  pressed: { borderColor: colors.primary, opacity: 0.92, transform: [{ scale: 0.98 }] },
  iconArea: { width: 96, alignItems: "center" },
  circle: { width: 56, height: 56, borderRadius: 28, alignItems: "center", justifyContent: "center", backgroundColor: colors.primarySoft },
  rate: {
    position: "absolute",
    top: -8,
    right: -4,
    borderRadius: radius.full,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderWidth: 2,
    borderColor: colors.surface,
  },
  rateText: { fontFamily: fontFamily.bodySemiBold, fontSize: 12.5 },
  label: {
    fontFamily: fontFamily.bodyMedium,
    fontSize: 12,
    lineHeight: 16,
    color: colors.ink,
    textAlign: "center",
    marginTop: 10,
    alignSelf: "stretch",
    paddingHorizontal: 4,
  },
  code: { fontFamily: fontFamily.body, fontSize: 10.5, color: colors.inkMuted, marginTop: 1, marginBottom: 8 },
  legende: { width: "100%", fontFamily: fontFamily.body, fontSize: 11.5, color: colors.inkMuted, marginTop: 2 },
  // Jauge de présence : piste grise, remplissage vert ; vide quand il n'y a pas encore de séance.
  jauge: { width: "62%", height: 4, borderRadius: 2, backgroundColor: colors.surfaceMuted, marginTop: "auto", overflow: "hidden" },
  jaugeRemplie: { height: 4, borderRadius: 2, backgroundColor: colors.primary },
});
