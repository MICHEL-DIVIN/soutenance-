import { ReactNode, useEffect, useRef, useState } from "react";
import { AccessibilityInfo, Animated, Easing, StyleProp, StyleSheet, ViewStyle } from "react-native";

/**
 * Motion design des écrans de début (intro, présentation, connexion), avec l'API `Animated` de React Native :
 * tout passe par le fil natif (`useNativeDriver`), sans bibliothèque ni module natif en plus.
 *
 * Le motif est celui de l'identité eduKa : l'onde de « scan » (anneaux concentriques), pas des effets génériques.
 * Si le téléphone demande de réduire les animations (réglage d'accessibilité), tout s'affiche directement.
 */

const BLEU_LOGO = "#0068FC";

/**
 * Heure (ms) à laquelle l'intro du lancement commence à s'effacer. Les animations d'entrée attendent ce moment,
 * sinon elles se joueraient cachées sous l'intro ; plus tard, ce délai vaut 0 et rien n'est retardé.
 */
let debutSortieIntro = 0;
const AVANT_SORTIE_INTRO = 1200;

/** Délai restant avant que l'intro ne laisse voir l'écran (0 si elle est finie ou absente). */
export function attenteIntro(): number {
  return Math.max(0, debutSortieIntro - Date.now());
}

/** `true` quand l'utilisateur a demandé moins d'animations (Android : « Supprimer les animations »). */
export function useMouvementReduit(): boolean {
  const [reduit, setReduit] = useState(false);
  useEffect(() => {
    let actif = true;
    AccessibilityInfo.isReduceMotionEnabled()
      .then((v) => actif && setReduit(v))
      .catch(() => {});
    const abo = AccessibilityInfo.addEventListener("reduceMotionChanged", setReduit);
    return () => {
      actif = false;
      abo.remove();
    };
  }, []);
  return reduit;
}

/** Apparition en fondu, en montant légèrement — `delai` permet les entrées en cascade. */
export function Apparition({
  children,
  delai = 0,
  decalage = 18,
  duree = 520,
  style,
}: {
  children: ReactNode;
  delai?: number;
  decalage?: number;
  duree?: number;
  style?: StyleProp<ViewStyle>;
}) {
  const reduit = useMouvementReduit();
  const p = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (reduit) {
      p.setValue(1);
      return;
    }
    const a = Animated.timing(p, { toValue: 1, duration: duree, delay: attenteIntro() + delai, easing: Easing.out(Easing.cubic), useNativeDriver: true });
    a.start();
    return () => a.stop();
  }, [p, delai, duree, reduit]);
  const translateY = p.interpolate({ inputRange: [0, 1], outputRange: [decalage, 0] });
  return <Animated.View style={[style, { opacity: p, transform: [{ translateY }] }]}>{children}</Animated.View>;
}

/** Flottement lent et continu (illustrations) : quelques pixels, pour donner de la vie sans distraire. */
export function Flottement({ children, amplitude = 6, duree = 2600, style }: { children: ReactNode; amplitude?: number; duree?: number; style?: StyleProp<ViewStyle> }) {
  const reduit = useMouvementReduit();
  const p = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (reduit) return;
    const boucle = Animated.loop(
      Animated.sequence([
        Animated.timing(p, { toValue: 1, duration: duree, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
        Animated.timing(p, { toValue: 0, duration: duree, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
      ]),
    );
    boucle.start();
    return () => boucle.stop();
  }, [p, duree, reduit]);
  const translateY = p.interpolate({ inputRange: [0, 1], outputRange: [0, -amplitude] });
  return <Animated.View style={[style, { transform: [{ translateY }] }]}>{children}</Animated.View>;
}

/** Secousse horizontale (erreur de saisie) : `secouer()` la déclenche, `style` va sur la vue à secouer. */
export function useSecousse() {
  const x = useRef(new Animated.Value(0)).current;
  const reduit = useMouvementReduit();
  const secouer = () => {
    if (reduit) return;
    x.setValue(0);
    Animated.sequence(
      [10, -9, 7, -5, 3, 0].map((v) => Animated.timing(x, { toValue: v, duration: 55, easing: Easing.linear, useNativeDriver: true })),
    ).start();
  };
  return { secouer, style: { transform: [{ translateX: x }] } };
}

/**
 * Intro au lancement : prend le relais de l'écran de démarrage natif (même logo, même place, même fond blanc),
 * émet deux ondes de « scan », puis s'efface vers l'application. Environ 1,3 s, sans bloquer les touchers.
 * `pret` est appelé à la première mise en page, pour masquer l'écran de démarrage natif sans clignotement.
 */
export function IntroAnimee({ pret }: { pret: () => void }) {
  const reduit = useMouvementReduit();
  const [fini, setFini] = useState(false);
  const onde1 = useRef(new Animated.Value(0)).current;
  const onde2 = useRef(new Animated.Value(0)).current;
  const logo = useRef(new Animated.Value(0)).current; // 0 → 1 : battement ; 1 → 2 : sortie
  const voile = useRef(new Animated.Value(1)).current;
  // Fixé au premier rendu, avant que les écrans en dessous ne lancent leurs animations d'entrée.
  const fixe = useRef(false);
  if (!fixe.current) {
    fixe.current = true;
    debutSortieIntro = Date.now() + AVANT_SORTIE_INTRO;
  }

  useEffect(() => {
    if (reduit) {
      debutSortieIntro = 0;
      const t = setTimeout(() => setFini(true), 250);
      return () => clearTimeout(t);
    }
    const onde = (v: Animated.Value) => Animated.timing(v, { toValue: 1, duration: 900, easing: Easing.out(Easing.cubic), useNativeDriver: true });
    const anim = Animated.sequence([
      Animated.delay(120),
      Animated.parallel([
        onde(onde1),
        Animated.sequence([Animated.delay(180), onde(onde2)]),
        Animated.timing(logo, { toValue: 1, duration: 520, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
      ]),
      Animated.parallel([
        Animated.timing(logo, { toValue: 2, duration: 380, easing: Easing.in(Easing.cubic), useNativeDriver: true }),
        Animated.timing(voile, { toValue: 0, duration: 420, delay: 60, easing: Easing.out(Easing.quad), useNativeDriver: true }),
      ]),
    ]);
    anim.start(() => setFini(true));
    return () => anim.stop();
  }, [reduit, onde1, onde2, logo, voile]);

  if (fini) return null;

  const echelle = logo.interpolate({ inputRange: [0, 0.5, 1, 2], outputRange: [1, 1.06, 1, 0.82] });
  const montee = logo.interpolate({ inputRange: [0, 1, 2], outputRange: [0, 0, -28] });
  const anneau = (v: Animated.Value) => ({
    opacity: v.interpolate({ inputRange: [0, 0.15, 1], outputRange: [0, 0.8, 0] }),
    transform: [{ scale: v.interpolate({ inputRange: [0, 1], outputRange: [0.45, 2.3] }) }],
  });

  return (
    <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.intro, { opacity: voile }]} onLayout={pret}>
      <Animated.View style={[styles.anneau, anneau(onde1)]} />
      <Animated.View style={[styles.anneau, styles.anneauFin, anneau(onde2)]} />
      <Animated.Image
        source={require("../assets/images/logo_eduka.png")}
        resizeMode="contain"
        style={[styles.logo, { transform: [{ translateY: montee }, { scale: echelle }] }]}
      />
    </Animated.View>
  );
}

// L'écran de démarrage natif (app.json) affiche splash-icon.png sur 260 dp, logo occupant 860/1024 de l'image.
const LARGEUR_LOGO = Math.round((260 * 860) / 1024);
const ANNEAU = 200;

const styles = StyleSheet.create({
  intro: { backgroundColor: "#FFFFFF", alignItems: "center", justifyContent: "center", zIndex: 100, elevation: 100 },
  logo: { width: LARGEUR_LOGO, height: Math.round((LARGEUR_LOGO * 851) / 1849) },
  anneau: { position: "absolute", width: ANNEAU, height: ANNEAU, borderRadius: ANNEAU / 2, borderWidth: 2.5, borderColor: BLEU_LOGO },
  anneauFin: { borderWidth: 1, borderStyle: "dashed" },
});

/** Pour les entrées en cascade : décalage standard entre deux éléments successifs. */
export const PAS_CASCADE = 70;
