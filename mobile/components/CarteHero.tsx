import { Children, Fragment, ReactNode } from "react";
import { StyleSheet, Text, View, ViewStyle } from "react-native";
import Svg, { Circle } from "react-native-svg";
import { colors } from "@/theme/colors";
import { cardRaised } from "@/theme/layout";
import { fontFamily } from "@/theme/typography";

// Bloc d'en-tête des écrans de suivi de l'enseignant (assiduité, progression, fiches) : une carte claire avec un grand
// chiffre, comme l'accueil étudiant. Elle n'est pas colorée d'office : c'est `couleur` — choisie par l'écran selon le
// sens de ce qu'il mesure (vert / orange / rouge pour un taux, une couleur neutre pour un avancement) — qui porte
// l'accent, le reste étant en encre et en gris.

export function CarteHero({ children, style }: { children: ReactNode; style?: ViewStyle }) {
  return <View style={[styles.carte, style]}>{children}</View>;
}

/** Jauge circulaire : `valeur` en % au centre, arc de la couleur choisie sur une piste grise. */
export function AnneauProgression({ valeur, taille = 92, epaisseur = 8, couleur = colors.primary }: { valeur: number | null; taille?: number; epaisseur?: number; couleur?: string }) {
  const r = (taille - epaisseur) / 2;
  const c = taille / 2;
  const circonference = 2 * Math.PI * r;
  const v = valeur === null ? 0 : Math.max(0, Math.min(valeur, 100));
  return (
    <View style={{ width: taille, height: taille, alignItems: "center", justifyContent: "center" }}>
      {/* Rotation par le style (et non par un <G origin>) : l'arc part de midi, sans avertissement sur le web. */}
      <Svg width={taille} height={taille} style={{ transform: [{ rotate: "-90deg" }] }}>
        <Circle cx={c} cy={c} r={r} stroke={colors.surfaceMuted} strokeWidth={epaisseur} fill="none" />
        {v > 0 && <Circle cx={c} cy={c} r={r} stroke={couleur} strokeWidth={epaisseur} strokeLinecap="round" strokeDasharray={circonference} strokeDashoffset={circonference * (1 - v / 100)} fill="none" />}
      </Svg>
      <View style={[StyleSheet.absoluteFill, styles.centre]}>
        <Text style={[styles.anneauValeur, { fontSize: taille * 0.3 }]}>
          {valeur === null ? "—" : valeur}
          {valeur !== null && <Text style={[styles.anneauUnite, { fontSize: taille * 0.15 }]}>%</Text>}
        </Text>
      </View>
    </View>
  );
}

/** Pastille de verdict : fond gris clair, texte en encre, le point porte la couleur du seuil atteint. */
export function VerdictHero({ texte, couleur }: { texte: string; couleur: string }) {
  return (
    <View style={styles.verdict}>
      <View style={[styles.verdictPoint, { backgroundColor: couleur }]} />
      <Text style={styles.verdictTexte}>{texte}</Text>
    </View>
  );
}

/** Une valeur et son libellé, sans fond : elle s'aligne avec ses voisines dans une `RangeeChiffres`. */
export function ChiffreHero({ valeur, libelle }: { valeur: string; libelle: string }) {
  return (
    <View style={styles.chiffre}>
      <Text style={styles.chiffreValeur}>{valeur}</Text>
      <Text style={styles.chiffreLibelle}>{libelle}</Text>
    </View>
  );
}

/** Rangée de chiffres sous un filet fin, séparés entre eux par des filets verticaux. */
export function RangeeChiffres({ children }: { children: ReactNode }) {
  const liste = Children.toArray(children);
  return (
    <View style={styles.rangeeChiffres}>
      {liste.map((enfant, i) => (
        <Fragment key={i}>
          {i > 0 && <View style={styles.filet} />}
          {enfant}
        </Fragment>
      ))}
    </View>
  );
}

export const heroStyles = StyleSheet.create({
  surtitre: { fontFamily: fontFamily.bodySemiBold, fontSize: 10.5, color: colors.inkMuted, textTransform: "uppercase", letterSpacing: 1 },
  titre: { fontFamily: fontFamily.bodyBold, fontSize: 18, color: colors.ink, lineHeight: 24, marginTop: 4 },
  note: { fontFamily: fontFamily.body, fontSize: 12.5, color: colors.inkSecondary, marginTop: 6, lineHeight: 17 },
  rangee: { flexDirection: "row", alignItems: "center", gap: 18 },
});

const styles = StyleSheet.create({
  carte: { ...cardRaised, backgroundColor: colors.surface, borderRadius: 18, padding: 18 },
  centre: { alignItems: "center", justifyContent: "center" },
  anneauValeur: { fontFamily: fontFamily.display, color: colors.ink, letterSpacing: -0.8 },
  anneauUnite: { fontFamily: fontFamily.bodySemiBold, color: colors.inkMuted, letterSpacing: 0 },
  verdict: { flexDirection: "row", alignItems: "center", gap: 6, alignSelf: "flex-start", backgroundColor: colors.surfaceMuted, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4, marginTop: 8 },
  verdictPoint: { width: 7, height: 7, borderRadius: 4 },
  verdictTexte: { fontFamily: fontFamily.bodySemiBold, fontSize: 12, color: colors.ink },
  rangeeChiffres: { flexDirection: "row", alignItems: "stretch", marginTop: 18, paddingTop: 16, borderTopWidth: 1, borderTopColor: colors.line },
  filet: { width: 1, backgroundColor: colors.line, marginHorizontal: 14 },
  chiffre: { flex: 1 },
  chiffreValeur: { fontFamily: fontFamily.display, fontSize: 20, color: colors.ink, letterSpacing: -0.4 },
  chiffreLibelle: { fontFamily: fontFamily.body, fontSize: 11.5, color: colors.inkMuted, marginTop: 2 },
});
