import { useEffect, useRef, useState } from "react";
import { LayoutChangeEvent, PanResponder, StyleSheet, Text, View } from "react-native";
import Svg, { Path } from "react-native-svg";
import { HAUTEUR_SIGNATURE, LARGEUR_SIGNATURE, cheminSvg } from "@/lib/signature";
import { colors } from "@/theme/colors";
import { fontFamily } from "@/theme/typography";

export const ENCRE_SIGNATURE = "#1E3A8A";
/** Épaisseur du tracé dans le repère 1000 × 400 : un peu plus forte qu'au web, l'écran d'un téléphone étant plus petit. */
export const EPAISSEUR_SIGNATURE = 7;
/** En dessous de cette distance (unités du repère), un point de plus n'apporte rien au tracé. */
const PAS_MIN = 3;

/**
 * Cadre de signature (CU7) : le professeur signe du doigt comme au bas d'une page. Les points sont enregistrés dans le repère fixe
 * 1000 × 400, indépendant de la taille de l'écran, et remontés à chaque levée du doigt. `cle` change → le cadre s'efface.
 */
export function PadSignature({ onChange, cle }: { onChange: (traits: number[][]) => void; cle: number }) {
  const [largeur, setLargeur] = useState(0);
  const [traits, setTraits] = useState<number[][]>([]);
  const [courant, setCourant] = useState<number[] | null>(null);
  // Les gestes sont traités par un PanResponder créé une fois : il lit l'état courant par des références.
  const largeurRef = useRef(0);
  const traitsRef = useRef<number[][]>([]);
  const courantRef = useRef<number[] | null>(null);
  const rappel = useRef(onChange);
  useEffect(() => {
    rappel.current = onChange;
  }, [onChange]);

  useEffect(() => {
    traitsRef.current = [];
    courantRef.current = null;
    setTraits([]);
    setCourant(null);
  }, [cle]);

  const point = (x: number, y: number): [number, number] => {
    const echelle = LARGEUR_SIGNATURE / Math.max(1, largeurRef.current);
    const borne = (v: number, max: number) => Math.max(0, Math.min(max, Math.round(v)));
    return [borne(x * echelle, LARGEUR_SIGNATURE), borne(y * echelle, HAUTEUR_SIGNATURE)];
  };

  const terminer = () => {
    const trait = courantRef.current;
    if (!trait) return;
    courantRef.current = null;
    traitsRef.current = [...traitsRef.current, trait];
    setTraits(traitsRef.current);
    setCourant(null);
    rappel.current(traitsRef.current.map((t) => [...t]));
  };

  const gestes = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      // Le tracé ne doit jamais être interrompu par un défilement de la feuille qui le contient.
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: (e) => {
        const p = point(e.nativeEvent.locationX, e.nativeEvent.locationY);
        courantRef.current = [...p];
        setCourant([...p]);
      },
      onPanResponderMove: (e) => {
        const trait = courantRef.current;
        if (!trait) return;
        const [x, y] = point(e.nativeEvent.locationX, e.nativeEvent.locationY);
        if (Math.hypot(x - trait[trait.length - 2], y - trait[trait.length - 1]) < PAS_MIN) return;
        trait.push(x, y);
        setCourant([...trait]);
      },
      onPanResponderRelease: terminer,
      onPanResponderTerminate: terminer,
    })
  ).current;

  const surLayout = (e: LayoutChangeEvent) => {
    largeurRef.current = e.nativeEvent.layout.width;
    setLargeur(e.nativeEvent.layout.width);
  };
  const hauteur = (largeur * HAUTEUR_SIGNATURE) / LARGEUR_SIGNATURE;

  return (
    <View style={[styles.cadre, { height: hauteur || undefined, aspectRatio: hauteur ? undefined : 2.5 }]} onLayout={surLayout} {...gestes.panHandlers} collapsable={false} accessibilityLabel="Cadre de signature">
      <View pointerEvents="none" style={styles.ligne} />
      <View pointerEvents="none" style={styles.croix}>
        <Text style={styles.croixTexte}>✕</Text>
      </View>
      <View pointerEvents="none" style={StyleSheet.absoluteFill}>
        {largeur > 0 && (
          <Svg width={largeur} height={hauteur} viewBox={`0 0 ${LARGEUR_SIGNATURE} ${HAUTEUR_SIGNATURE}`}>
            <Path d={cheminSvg(courant ? [...traits, courant] : traits)} fill="none" stroke={ENCRE_SIGNATURE} strokeWidth={EPAISSEUR_SIGNATURE} strokeLinecap="round" strokeLinejoin="round" />
          </Svg>
        )}
      </View>
      {traits.length === 0 && !courant && (
        <View pointerEvents="none" style={styles.aide}>
          <Text style={styles.aideTexte}>Signez ici avec le doigt</Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  cadre: { width: "100%", backgroundColor: colors.white, borderRadius: 16, borderWidth: 1, borderColor: colors.border, overflow: "hidden" },
  ligne: { position: "absolute", left: 24, right: 24, bottom: "26%", borderBottomWidth: 1.5, borderBottomColor: colors.border, borderStyle: "dashed" },
  croix: { position: "absolute", left: 10, bottom: "27%" },
  croixTexte: { fontFamily: fontFamily.bodyMedium, fontSize: 18, color: colors.border },
  aide: { position: "absolute", left: 0, right: 0, bottom: 8, alignItems: "center" },
  aideTexte: { fontFamily: fontFamily.body, fontSize: 12.5, color: colors.inkMuted },
});
