import { Pressable, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { rateTone } from "@/components/SubjectGrid";
import { tints, colors, type TintKey } from "@/theme/colors";
import { radius } from "@/theme/layout";
import { fontFamily } from "@/theme/typography";

export type ClasseResume = {
  id: string;
  nom: string;
  ues: { id: string; code: string; nom: string }[];
  /** Taux de présence du semestre sur les séances assurées par l'enseignant ; `null` sans séance. */
  taux: number | null;
  /** Séances de l'enseignant dans cette classe aujourd'hui (hors annulées). */
  aujourdhui: number;
  /** Un appel est ouvert en ce moment dans cette classe. */
  appelEnCours: boolean;
};

const TEINTES: TintKey[] = ["blue", "purple", "teal", "orange", "pink", "indigo", "green"];

/**
 * « Mes classes » de l'accueil enseignant : deux colonnes de cartes, une par classe, avec ses UE, les séances du jour
 * et le taux de présence du semestre. Toucher une carte ouvre l'écran de la classe (appel du jour, UE, suivi).
 */
export function ClassesGrid({ classes, onPress }: { classes: ClasseResume[]; onPress: (c: ClasseResume) => void }) {
  return (
    <View style={styles.grille}>
      {classes.map((c, i) => {
        const teinte = tints[TEINTES[i % TEINTES.length]];
        const ton = rateTone(c.taux);
        return (
          <Pressable
            key={c.id}
            onPress={() => onPress(c)}
            accessibilityRole="button"
            accessibilityLabel={`Classe ${c.nom}, ${c.ues.length} ECUE, ${c.taux === null ? "aucune séance" : `${c.taux} % de présence`}`}
            style={({ pressed }) => [styles.carte, c.appelEnCours && { borderColor: colors.primary, borderWidth: 2 }, pressed && styles.appui]}
          >
            <View style={styles.haut}>
              <View style={[styles.icone, { backgroundColor: teinte.bg }]}>
                <Ionicons name="people" size={20} color={teinte.fg} />
              </View>
              <View style={[styles.taux, { backgroundColor: ton.bg }]}>
                <Text style={[styles.tauxTexte, { color: ton.fg }]}>{c.taux === null ? "-" : `${c.taux}%`}</Text>
              </View>
            </View>
            <Text style={styles.nom} numberOfLines={2}>
              {c.nom}
            </Text>
            <Text style={styles.ues} numberOfLines={2}>
              {c.ues.map((u) => u.nom).join(" · ")}
            </Text>
            <Text style={[styles.jour, (c.appelEnCours || c.aujourdhui > 0) && { color: colors.primary }]}>
              {c.appelEnCours ? "Appel en cours" : c.aujourdhui === 0 ? "Pas de cours aujourd'hui" : `${c.aujourdhui} séance${c.aujourdhui > 1 ? "s" : ""} aujourd'hui`}
            </Text>
          </Pressable>
        );
      })}
      <Text style={styles.legende}>Pourcentage : présence de vos séances ce semestre. Touchez une classe pour l&apos;appel et ses ECUE.</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  grille: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", rowGap: 10 },
  carte: {
    width: "48.5%",
    backgroundColor: colors.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#F1F5F9",
    shadowColor: "#0F172A",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 6,
    elevation: 2,
    padding: 14,
    gap: 4,
  },
  appui: { opacity: 0.92, transform: [{ scale: 0.98 }] },
  haut: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 6 },
  icone: { width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center" },
  taux: { borderRadius: radius.full, paddingHorizontal: 8, paddingVertical: 3 },
  tauxTexte: { fontFamily: fontFamily.bodySemiBold, fontSize: 12.5 },
  nom: { fontFamily: fontFamily.bodyBold, fontSize: 14.5, color: colors.ink },
  ues: { fontFamily: fontFamily.body, fontSize: 12, color: colors.inkSecondary },
  jour: { fontFamily: fontFamily.bodyMedium, fontSize: 11.5, color: colors.inkMuted, marginTop: 4 },
  legende: { width: "100%", fontFamily: fontFamily.body, fontSize: 11.5, color: colors.inkMuted, marginTop: 2 },
});
