import { StyleSheet, Text, View } from "react-native";
import { PastilleSeance } from "@/components/Ui";
import type { SeanceVue, StatutSeance } from "@/lib/types";
import { colors } from "@/theme/colors";
import { cardRaised } from "@/theme/layout";
import { fontFamily } from "@/theme/typography";

/** Couleur du repère sur la ligne du temps : ce qui est fait, ce qui se passe, ce qui est annulé, ce qui vient. */
const REPERE: Record<StatutSeance, string> = {
  effectuee: colors.success,
  en_cours: colors.primary,
  annulee: colors.danger,
  prevue: colors.border,
};

/**
 * Programme de la journée : une ligne du temps verticale, une carte par séance (horaire, matière, salle et enseignant,
 * statut). La séance en cours est mise en avant ; celles qui sont finies ou annulées s'estompent.
 */
export function ProgrammeDuJour({ seances }: { seances: SeanceVue[] }) {
  const liste = [...seances].sort((a, b) => a.heureDebut.localeCompare(b.heureDebut));
  return (
    <View>
      {liste.map((s, i) => {
        const enCours = s.statut === "en_cours";
        const dernier = i === liste.length - 1;
        const estompe = s.statut === "effectuee" || s.statut === "annulee";
        return (
          <View key={s.id} style={styles.ligne} accessible accessibilityLabel={`${s.heureDebut} à ${s.heureFin}, ${s.ue.nom}, ${s.salle?.nom ?? "Salle à définir"}`}>
            <View style={styles.rail}>
              <View style={[styles.repere, { backgroundColor: s.statut === "prevue" ? colors.surface : REPERE[s.statut], borderColor: REPERE[s.statut] }, enCours && styles.repereEnCours]} />
              {!dernier && <View style={styles.trait} />}
            </View>
            <View style={[styles.carte, enCours && styles.carteEnCours, estompe && { opacity: 0.65 }, !dernier && { marginBottom: 12 }]}>
              <View style={styles.haut}>
                <Text style={styles.heures}>
                  {s.heureDebut} - {s.heureFin}
                </Text>
                <PastilleSeance statut={s.statut} nonAssuree={s.nonAssuree} />
              </View>
              <Text style={[styles.ue, s.statut === "annulee" && { textDecorationLine: "line-through" }]} numberOfLines={1}>
                {s.ue.nom}
              </Text>
              <Text style={styles.meta} numberOfLines={1}>
                {s.salle?.nom ?? "Salle à définir"} · {s.enseignant.nom}
              </Text>
            </View>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  ligne: { flexDirection: "row", gap: 12 },
  rail: { width: 16, alignItems: "center", paddingTop: 18 },
  repere: { width: 12, height: 12, borderRadius: 6, borderWidth: 2 },
  repereEnCours: { width: 16, height: 16, borderRadius: 8, borderWidth: 4, borderColor: colors.primarySoftStrong, backgroundColor: colors.primary },
  trait: { flex: 1, width: 2, marginTop: 4, marginBottom: -12, backgroundColor: colors.border, borderRadius: 1 },
  carte: { ...cardRaised, flex: 1, backgroundColor: colors.surface, borderRadius: 18, padding: 14 },
  carteEnCours: { borderColor: colors.primary, backgroundColor: colors.primarySoft },
  haut: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  heures: { fontFamily: fontFamily.bodyBold, fontSize: 13.5, color: colors.ink, fontVariant: ["tabular-nums"] },
  ue: { fontFamily: fontFamily.bodySemiBold, fontSize: 15.5, color: colors.ink, letterSpacing: -0.2, marginTop: 8 },
  meta: { fontFamily: fontFamily.body, fontSize: 13, color: colors.inkMuted, marginTop: 3 },
});
