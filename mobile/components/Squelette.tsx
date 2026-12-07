import { useEffect, useRef, type ReactNode } from "react";
import { Animated, Easing, StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import { colors } from "@/theme/colors";
import { cardRaised } from "@/theme/layout";

/**
 * Emplacements de chargement : à la place d'un message « Aucune séance » qui apparaîtrait pendant que les données
 * arrivent, des blocs gris qui respirent doucement. Un seul battement partagé par tous les blocs d'un groupe.
 */
export function Respiration({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const p = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const boucle = Animated.loop(
      Animated.sequence([
        Animated.timing(p, { toValue: 1, duration: 700, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
        Animated.timing(p, { toValue: 0, duration: 700, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
      ])
    );
    boucle.start();
    return () => boucle.stop();
  }, [p]);
  return (
    <Animated.View accessibilityLabel="Chargement" accessibilityRole="progressbar" style={[style, { opacity: p.interpolate({ inputRange: [0, 1], outputRange: [1, 0.45] }) }]}>
      {children}
    </Animated.View>
  );
}

/** Grille « Mes matières / Mes UE » en cours de chargement : mêmes dimensions que `SubjectGrid`. */
export function SqueletteGrille({ cellules = 6 }: { cellules?: number }) {
  return (
    <Respiration style={styles.grille}>
      {Array.from({ length: cellules }, (_, i) => (
        <View key={i} style={styles.cellule}>
          <View style={styles.cercle} />
          <View style={styles.trait} />
        </View>
      ))}
    </Respiration>
  );
}

/** Liste de séances en cours de chargement : mêmes dimensions que les cartes de `AttendanceList`. */
export function SqueletteLignes({ lignes = 3 }: { lignes?: number }) {
  return (
    <Respiration style={{ gap: 12 }}>
      {Array.from({ length: lignes }, (_, i) => (
        <View key={i} style={styles.ligne}>
          <View style={styles.heure}>
            <View style={[styles.bloc, { width: 40, height: 14 }]} />
            <View style={[styles.bloc, { width: 32, height: 11, marginTop: 6 }]} />
          </View>
          <View style={{ flex: 1 }}>
            <View style={[styles.bloc, { width: "70%", height: 15 }]} />
            <View style={[styles.bloc, { width: "45%", height: 12, marginTop: 8 }]} />
          </View>
        </View>
      ))}
    </Respiration>
  );
}

const styles = StyleSheet.create({
  bloc: { backgroundColor: colors.surfaceMuted, borderRadius: 6 },
  grille: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", rowGap: 10 },
  cellule: { ...cardRaised, width: "31.5%", minHeight: 148, backgroundColor: colors.surface, borderRadius: 16, paddingTop: 14, alignItems: "center" },
  cercle: { width: 56, height: 56, borderRadius: 28, backgroundColor: colors.surfaceMuted },
  trait: { width: "55%", height: 12, borderRadius: 6, backgroundColor: colors.surfaceMuted, marginTop: 14 },
  ligne: { ...cardRaised, flexDirection: "row", alignItems: "center", gap: 14, backgroundColor: colors.surface, borderRadius: 18, padding: 16 },
  heure: { width: 54 },
});
