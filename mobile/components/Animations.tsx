import { ReactNode, useEffect, useRef, useState } from "react";
import { AccessibilityInfo, Animated, Easing, StyleProp, StyleSheet, View, ViewStyle, useWindowDimensions } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { fontFamily } from "@/theme/typography";

/**
 * Motion design des écrans de début (intro, présentation, connexion), avec l'API `Animated` de React Native :
 * tout passe par le fil natif (`useNativeDriver`), sans bibliothèque ni module natif en plus.
 *
 * Le motif est celui de l'identité eduKa : l'onde de « scan » (anneaux concentriques), pas des effets génériques.
 * Si le téléphone demande de réduire les animations (réglage d'accessibilité), tout s'affiche directement.
 */

/**
 * Heure (ms) à laquelle l'intro du lancement commence à s'effacer. Les animations d'entrée attendent ce moment,
 * sinon elles se joueraient cachées sous l'intro ; plus tard, ce délai vaut 0 et rien n'est retardé.
 */
let debutSortieIntro = 0;
const AVANT_SORTIE_INTRO = 2800; // = 0,88 × la durée de l'intro (voir IntroAnimee)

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

/** Apparition en fondu, en montant légèrement - `delai` permet les entrées en cascade. */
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
 * Intro au lancement. Elle prend le relais de l'écran de démarrage natif - même fond blanc, même logo vert, même place,
 * donc aucune cassure - puis joue une séquence de 3,2 s, d'un seul tenant :
 *
 *   1. le fond vert profond apparaît en fondu et le logo passe du vert au blanc ;
 *   2. la signature « Présence · Assiduité · Réussite » arrive : « Présence » par la gauche, « Réussite » par la droite,
 *      « Assiduité » se fond entre les deux ; trois ondes fines partent du logo (le motif du « scan ») ;
 *   3. pause de lecture ;
 *   4. un carré blanc aux coins arrondis naît au centre et s'ouvre jusqu'à recouvrir tout l'écran ; le logo et la
 *      signature retrouvent leurs couleurs (vert) à mesure que le blanc les rejoint ;
 *   5. l'ensemble se dissout vers l'application, le logo montant légèrement.
 *
 * Une seule valeur `t` (0 → 1) pilote tout, par interpolations : les éléments restent parfaitement synchronisés, et
 * tout passe par le fil natif (y compris l'ouverture du carré, qui grandit par échelle uniforme - les coins gardent
 * leur proportion). Les touchers ne sont jamais bloqués. `pret` est appelé à la première mise en page, pour masquer
 * l'écran de démarrage natif sans clignotement. Mouvement réduit : simple fondu, sans séquence.
 */
const DUREE_INTRO = 3200;
// Fond de l'intro : un dégradé vert très sombre, qui laisse le logo blanc et les mots ressortir.
const FOND_INTRO = ["#052A19", "#0A4A2B", "#0F6A3C"] as const;
// Vert d'encre des mots une fois le blanc installé (celui des « edu » du logo).
const VERT_ENCRE = "#0F5A35";
// Taille initiale du carré qui s'ouvre (px).
const GRAINE = 46;

/** Un mot de la signature : deux exemplaires superposés (blanc, puis vert) dont les opacités s'échangent. */
function MotSignature({ texte, blanc, encre, entree }: { texte: string; blanc: Animated.AnimatedInterpolation<number>; encre: Animated.AnimatedInterpolation<number>; entree: object }) {
  return (
    <Animated.View style={entree as ViewStyle}>
      <Animated.Text style={[styles.signatureTexte, { opacity: blanc }]}>{texte}</Animated.Text>
      <Animated.Text style={[styles.signatureTexte, styles.signatureEncre, { opacity: encre }]}>{texte}</Animated.Text>
    </Animated.View>
  );
}

export function IntroAnimee({ pret }: { pret: () => void }) {
  const reduit = useMouvementReduit();
  const { width: W, height: H } = useWindowDimensions();
  const [fini, setFini] = useState(false);
  const t = useRef(new Animated.Value(0)).current;
  const voile = useRef(new Animated.Value(1)).current; // utilisé seulement en mouvement réduit
  // Fixé au premier rendu, avant que les écrans en dessous ne lancent leurs animations d'entrée.
  const fixe = useRef(false);
  if (!fixe.current) {
    fixe.current = true;
    debutSortieIntro = Date.now() + AVANT_SORTIE_INTRO;
  }

  useEffect(() => {
    if (reduit) {
      debutSortieIntro = 0;
      const anim = Animated.timing(voile, { toValue: 0, duration: 250, useNativeDriver: true });
      anim.start(() => setFini(true));
      return () => anim.stop();
    }
    const anim = Animated.timing(t, { toValue: 1, duration: DUREE_INTRO, easing: Easing.linear, useNativeDriver: true });
    anim.start(({ finished }) => finished && setFini(true));
    return () => anim.stop();
  }, [reduit, t, voile]);

  if (fini) return null;

  // Fenêtre [a, b] de la séquence → valeur de sortie, avec une courbe d'accélération au choix.
  const fenetre = (a: number, b: number, de: number, vers: number, easing: (x: number) => number = Easing.inOut(Easing.cubic)) =>
    t.interpolate({ inputRange: [0, a, b, 1], outputRange: [de, de, vers, vers], easing, extrapolate: "clamp" });
  // Valeur par paliers : suit les points (instant, valeur) en ligne droite entre eux.
  const paliers = (points: [number, number][]) => t.interpolate({ inputRange: [0, ...points.map((p) => p[0]), 1], outputRange: [points[0][1], ...points.map((p) => p[1]), points[points.length - 1][1]], extrapolate: "clamp" });

  const fond = fenetre(0, 0.15, 0, 1, Easing.out(Easing.cubic));
  // Logo : vert au départ (relais du démarrage natif), blanc sur le fond sombre, de nouveau vert quand le carré blanc arrive.
  const logoVert = paliers([[0.03, 1], [0.15, 0], [0.64, 0], [0.8, 1]]);
  const logoBlanc = paliers([[0.03, 0], [0.15, 1], [0.64, 1], [0.8, 0]]);
  const echelleLogo = paliers([[0, 1], [0.15, 1.04], [0.8, 1.04], [1, 1.1]]);
  const monteeLogo = fenetre(0.88, 1, 0, -14);

  // Carré blanc : une graine au centre, qui grandit par échelle uniforme jusqu'à dépasser l'écran. Côté 1,25 × la plus grande
  // dimension et coins à 30 % : l'écran entier reste couvert, y compris sur tablette.
  const cote = Math.ceil(Math.max(W, H) * 1.25);
  const carre = fenetre(0.56, 0.8, GRAINE / cote, 1, Easing.inOut(Easing.cubic));
  const carreVisible = paliers([[0.555, 0], [0.565, 1]]);

  // Trois ondes décalées pendant la lecture : chacune naît au centre du logo, grandit et s'éteint.
  const onde = (debut: number) => ({
    opacity: t.interpolate({ inputRange: [0, debut, debut + 0.08, debut + 0.3, 1], outputRange: [0, 0, 0.45, 0, 0], extrapolate: "clamp" }),
    transform: [{ scale: t.interpolate({ inputRange: [0, debut, debut + 0.3, 1], outputRange: [0.7, 0.7, 2.3, 2.3], easing: Easing.out(Easing.cubic), extrapolate: "clamp" }) }],
  });
  const ondes = [onde(0.2), onde(0.28), onde(0.36)];

  // Signature : le premier mot arrive de la gauche, le dernier de la droite, ceux du milieu se fondent.
  const mots = fenetre(0.14, 0.34, 0, 1, Easing.out(Easing.cubic));
  const venantGauche = { opacity: mots, transform: [{ translateX: fenetre(0.14, 0.36, -W * 0.55, 0, Easing.out(Easing.cubic)) }] };
  const venantDroite = { opacity: mots, transform: [{ translateX: fenetre(0.14, 0.36, W * 0.55, 0, Easing.out(Easing.cubic)) }] };
  const auMilieu = { opacity: fenetre(0.2, 0.38, 0, 1, Easing.out(Easing.cubic)) };
  // Couleur des mots : blancs sur le fond sombre, verts dès que le carré blanc les atteint.
  const blanc = paliers([[0.6, 1], [0.74, 0]]);
  const encre = paliers([[0.6, 0], [0.74, 1]]);

  const sortie = fenetre(0.88, 1, 1, 0, Easing.in(Easing.quad));

  return (
    <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.intro, { opacity: reduit ? voile : sortie }]} onLayout={pret}>
      {!reduit && (
        <>
          <Animated.View style={[StyleSheet.absoluteFill, { opacity: fond }]}>
            <LinearGradient colors={FOND_INTRO} locations={[0, 0.55, 1]} start={{ x: 0.1, y: 0 }} end={{ x: 0.9, y: 1 }} style={StyleSheet.absoluteFill} />
          </Animated.View>
          {ondes.map((o, i) => (
            <Animated.View key={i} style={[styles.anneau, o]} />
          ))}
          <Animated.View style={[styles.carre, { width: cote, height: cote, borderRadius: cote * 0.3, left: (W - cote) / 2, top: (H - cote) / 2, opacity: carreVisible, transform: [{ scale: carre }] }]} />
        </>
      )}

      <Animated.View style={{ alignItems: "center", transform: [{ translateY: monteeLogo }, { scale: echelleLogo }] }}>
        <View>
          <Animated.Image source={require("../assets/images/logo_eduka.png")} resizeMode="contain" style={[styles.logo, { opacity: reduit ? 1 : logoVert }]} />
          {!reduit && <Animated.Image source={require("../assets/images/logo_eduka.png")} resizeMode="contain" style={[styles.logo, styles.logoBlanc, { opacity: logoBlanc }]} />}
        </View>
      </Animated.View>

      {!reduit && (
        <View style={styles.signature}>
          <MotSignature texte="PRÉSENCE" blanc={blanc} encre={encre} entree={venantGauche} />
          <MotSignature texte="·" blanc={blanc} encre={encre} entree={auMilieu} />
          <MotSignature texte="ASSIDUITÉ" blanc={blanc} encre={encre} entree={auMilieu} />
          <MotSignature texte="·" blanc={blanc} encre={encre} entree={auMilieu} />
          <MotSignature texte="RÉUSSITE" blanc={blanc} encre={encre} entree={venantDroite} />
        </View>
      )}
    </Animated.View>
  );
}

// L'écran de démarrage natif (app.json) affiche splash-icon.png sur 260 dp, logo occupant 860/1024 de l'image.
const LARGEUR_LOGO = Math.round((260 * 860) / 1024);
const ANNEAU = 210;

const styles = StyleSheet.create({
  intro: { backgroundColor: "#FFFFFF", alignItems: "center", justifyContent: "center", zIndex: 100, elevation: 100, overflow: "hidden" },
  carre: { position: "absolute", backgroundColor: "#FFFFFF" },
  logo: { width: LARGEUR_LOGO, height: Math.round((LARGEUR_LOGO * 851) / 1849) },
  // Même image, teintée en blanc, superposée au logo vert : le fondu enchaîné passe du vert au blanc sans saut.
  logoBlanc: { position: "absolute", left: 0, top: 0, tintColor: "#FFFFFF" },
  anneau: { position: "absolute", width: ANNEAU, height: ANNEAU, borderRadius: ANNEAU / 2, borderWidth: 1.5, borderColor: "#FFFFFF" },
  signature: { position: "absolute", bottom: "17%", flexDirection: "row", alignItems: "center", gap: 9 },
  signatureTexte: { fontFamily: fontFamily.bodyMedium, fontSize: 11, letterSpacing: 3, color: "rgba(255,255,255,0.92)" },
  // Second exemplaire du mot, en vert : posé exactement sur le premier, il le remplace quand le blanc arrive.
  signatureEncre: { position: "absolute", left: 0, top: 0, color: VERT_ENCRE },
});

/** Pour les entrées en cascade : décalage standard entre deux éléments successifs. */
export const PAS_CASCADE = 70;
