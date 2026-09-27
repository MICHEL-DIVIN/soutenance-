import { StyleSheet, Text, View } from "react-native";
import { Carte } from "@/components/Ui";
import { colors } from "@/theme/colors";
import { fontFamily } from "@/theme/typography";

export type Tuile = { valeur: string; libelle: string; couleur?: string };

/**
 * Trois grands chiffres en tête d'un écran : la même recette que « Mes présences » côté étudiant
 * (tuile relevée, chiffre en gras, libellé dessous). Le chiffre reste en encre ; une couleur ne lui est
 * donnée que si elle dit quelque chose (un taux, une alerte), pas pour décorer.
 */
export function TuilesChiffres({ tuiles }: { tuiles: Tuile[] }) {
  return (
    <View style={styles.rangee}>
      {tuiles.map((t) => (
        <Carte key={t.libelle} style={styles.tuile}>
          <Text style={[styles.valeur, { color: t.couleur ?? colors.ink }]}>{t.valeur}</Text>
          <Text style={styles.libelle}>{t.libelle}</Text>
        </Carte>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  rangee: { flexDirection: "row", gap: 8, marginBottom: 16 },
  tuile: { flex: 1, alignItems: "center", paddingVertical: 11, shadowOpacity: 0, elevation: 0 },
  valeur: { fontFamily: fontFamily.bodyBold, fontSize: 20 },
  libelle: { fontFamily: fontFamily.body, fontSize: 11.5, color: colors.inkSecondary, marginTop: 2 },
});
