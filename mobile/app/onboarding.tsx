import { useCallback, useEffect, useRef, useState } from "react";
import {
  Animated,
  Easing,
  FlatList,
  Image,
  ImageSourcePropType,
  NativeScrollEvent,
  NativeSyntheticEvent,
  Pressable,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { LinearGradient } from "expo-linear-gradient";
import { StatusBar } from "expo-status-bar";
import { router } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useOnboarding } from "@/lib/onboarding";
import { EduArrow } from "@/components/EduIcons";
import { Apparition, Flottement, PAS_CASCADE, attenteIntro, useMouvementReduit } from "@/components/Animations";
import { colors } from "@/theme/colors";
import { fontFamily } from "@/theme/typography";

// Présentation eduKa (premier lancement). Chaque étape montre une vraie
// fonction de l'app dans le panneau bleu, cadrée par les coins du scanner -
// le motif qui revient dans l'app (écran de scan).
type Step = {
  id: string;
  title: string;
  text: string;
  image?: ImageSourcePropType;
  ratio?: number;
};

const STEPS: Step[] = [
  {
    id: "journee",
    title: "Votre journée de cours, d'un coup d'œil",
    text: "La séance en cours, la salle et l'enseignant s'affichent dès l'ouverture de l'app.",
    image: require("../assets/images/hero_student_laptop.png"),
    ratio: 900 / 627,
  },
  {
    id: "scan",
    title: "Scannez le QR de la salle",
    text: "Votre présence est enregistrée en quelques secondes, séance par séance.",
  },
  {
    id: "justifier",
    title: "Justifiez une absence sans vous déplacer",
    text: "Photographiez votre justificatif et suivez son traitement depuis l'app.",
    image: require("../assets/images/hero_student_justification.png"),
    ratio: 900 / 655,
  },
];

export default function OnboardingScreen() {
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const { markSeen } = useOnboarding();
  const listRef = useRef<FlatList<Step>>(null);
  // Position du défilement, suivie sur le fil natif : parallaxe des illustrations, fondu des textes et
  // remplissage de la barre de progression suivent le doigt, image par image.
  const scrollX = useRef(new Animated.Value(0)).current;
  const reduit = useMouvementReduit();
  const entree = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    // Le panneau bleu descend en place à l'ouverture (après l'intro du lancement).
    if (reduit) return entree.setValue(1);
    Animated.sequence([
      Animated.delay(attenteIntro()),
      Animated.spring(entree, { toValue: 1, damping: 16, stiffness: 110, mass: 0.9, useNativeDriver: true }),
    ]).start();
  }, [entree, reduit]);
  const [active, setActive] = useState(0);
  const panelH = Math.round(height * 0.56);
  const frameSize = Math.min(width * 0.7, panelH * 0.62);
  const frameTop = insets.top + panelH * 0.14;
  const last = active === STEPS.length - 1;

  const onMomentumScrollEnd = useCallback(
    (e: NativeSyntheticEvent<NativeScrollEvent>) => setActive(Math.round(e.nativeEvent.contentOffset.x / width)),
    [width]
  );

  const finish = () => {
    markSeen();
    router.replace("/");
  };

  const next = () => {
    if (last) return finish();
    // Sur web, onMomentumScrollEnd ne suit pas un défilement programmé : on
    // avance l'état directement.
    listRef.current?.scrollToOffset({ offset: (active + 1) * width, animated: true });
    setActive(active + 1);
  };

  return (
    <View style={styles.root}>
      <StatusBar style="light" />
      <Animated.FlatList
        ref={listRef}
        data={STEPS}
        keyExtractor={(s) => s.id}
        horizontal
        pagingEnabled
        bounces={false}
        showsHorizontalScrollIndicator={false}
        onMomentumScrollEnd={onMomentumScrollEnd}
        onScroll={Animated.event([{ nativeEvent: { contentOffset: { x: scrollX } } }], { useNativeDriver: true })}
        scrollEventThrottle={16}
        renderItem={({ item, index }) => {
          // Page à droite, page affichée, page à gauche.
          const plage = [(index - 1) * width, index * width, (index + 1) * width];
          const derive = (d: number) => scrollX.interpolate({ inputRange: plage, outputRange: [-d, 0, d], extrapolate: "clamp" });
          const visible = scrollX.interpolate({ inputRange: plage, outputRange: [0, 1, 0], extrapolate: "clamp" });
          const cadre = scrollX.interpolate({ inputRange: plage, outputRange: [0.82, 1, 0.82], extrapolate: "clamp" });
          return (
            <View style={{ width }}>
              <Animated.View
                style={[
                  styles.panel,
                  { height: panelH },
                  index === 0 && {
                    transform: [{ translateY: entree.interpolate({ inputRange: [0, 1], outputRange: [-panelH * 0.18, 0] }) }],
                  },
                ]}
              >
                <Animated.View style={[StyleSheet.absoluteFill, { transform: [{ scale: cadre }] }]}>
                  <ScanFrame size={frameSize} top={frameTop} animated={item.id === "scan"} />
                </Animated.View>
                {item.image ? (
                  // Parallaxe : l'illustration glisse moins vite que la page, et flotte doucement.
                  <Animated.View style={[styles.imageWrap, { opacity: visible, transform: [{ translateX: derive(width * 0.35) }] }]}>
                    <Flottement amplitude={7}>
                      <Image
                        source={item.image}
                        resizeMode="contain"
                        style={{
                          width: width * 0.96,
                          height: Math.min((width * 0.96) / (item.ratio ?? 1.4), panelH * 0.78),
                        }}
                      />
                    </Flottement>
                  </Animated.View>
                ) : (
                  <Animated.View style={[styles.qrWrap, { top: frameTop, height: frameSize, opacity: visible, transform: [{ scale: cadre }] }]}>
                    <Flottement amplitude={5} duree={1800}>
                      <Ionicons name="qr-code" size={Math.min(width * 0.3, 130)} color="rgba(255,255,255,0.95)" />
                    </Flottement>
                  </Animated.View>
                )}
              </Animated.View>

              <Animated.View style={[styles.textBlock, { opacity: visible, transform: [{ translateX: derive(width * 0.18) }] }]}>
                <Apparition delai={index === 0 ? 260 : 0}>
                  <Text style={styles.step}>
                    Étape {index + 1} sur {STEPS.length}
                  </Text>
                </Apparition>
                <Apparition delai={index === 0 ? 260 + PAS_CASCADE : 0}>
                  <Text style={styles.title}>{item.title}</Text>
                </Apparition>
                <Apparition delai={index === 0 ? 260 + 2 * PAS_CASCADE : 0}>
                  <Text style={styles.text}>{item.text}</Text>
                </Apparition>
              </Animated.View>
            </View>
          );
        }}
      />

      <View style={[styles.topBar, { top: insets.top + 12 }]} pointerEvents="box-none">
        <Text style={styles.brand}>eduKa</Text>
        {!last && (
          <Pressable onPress={finish} hitSlop={10} style={styles.skip} accessibilityRole="button">
            <Text style={styles.skipText}>Passer</Text>
          </Pressable>
        )}
      </View>

      <Apparition delai={520} style={[styles.footer, { paddingBottom: insets.bottom + 20 }]}>
        <View style={styles.progress}>
          {STEPS.map((s, i) => (
            // La barre se remplit en suivant le doigt, étape après étape.
            <View key={s.id} style={styles.segment}>
              <Animated.View
                style={[
                  styles.segmentFill,
                  { opacity: scrollX.interpolate({ inputRange: [(i - 1) * width, i * width], outputRange: [0, 1], extrapolate: "clamp" }) },
                ]}
              />
            </View>
          ))}
        </View>
        <Pressable
          onPress={next}
          accessibilityRole="button"
          accessibilityLabel={last ? "Commencer" : "Étape suivante"}
          style={({ pressed }) => [styles.nextBtn, last && styles.nextBtnWide, pressed && { transform: [{ scale: 0.96 }] }]}
        >
          {last && (
            <Apparition decalage={0} duree={260}>
              <Text style={styles.nextText}>Commencer</Text>
            </Apparition>
          )}
          <EduArrow size={24} color={colors.white} strokeWidth={2.5} />
        </Pressable>
      </Apparition>
    </View>
  );
}

function ScanFrame({ size, top, animated }: { size: number; top: number; animated: boolean }) {
  const progress = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!animated) return;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(progress, { toValue: 1, duration: 1600, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
        Animated.timing(progress, { toValue: 0, duration: 1600, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [animated, progress]);
  const translateY = progress.interpolate({ inputRange: [0, 1], outputRange: [16, size - 20] });

  return (
    <View pointerEvents="none" style={[styles.frame, { width: size, height: size, top, opacity: animated ? 1 : 0.35 }]}>
      <View style={[styles.corner, styles.cTL]} />
      <View style={[styles.corner, styles.cTR]} />
      <View style={[styles.corner, styles.cBR]} />
      <View style={[styles.corner, styles.cBL]} />
      {animated && (
        <Animated.View style={[styles.scanLine, { transform: [{ translateY }] }]}>
          <LinearGradient
            colors={["rgba(255,255,255,0)", "rgba(255,255,255,0.95)", "rgba(255,255,255,0)"]}
            start={{ x: 0, y: 0.5 }}
            end={{ x: 1, y: 0.5 }}
            style={{ height: 3, borderRadius: 2 }}
          />
        </Animated.View>
      )}
    </View>
  );
}

const CORNER = 42;

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.paper },
  panel: { backgroundColor: colors.primary, borderBottomLeftRadius: 36, borderBottomRightRadius: 36, overflow: "hidden" },
  frame: { position: "absolute", alignSelf: "center" },
  corner: { position: "absolute", width: CORNER, height: CORNER, borderColor: colors.white },
  cTL: { top: 0, left: 0, borderTopWidth: 5, borderLeftWidth: 5, borderTopLeftRadius: 26 },
  cTR: { top: 0, right: 0, borderTopWidth: 5, borderRightWidth: 5, borderTopRightRadius: 26 },
  cBR: { bottom: 0, right: 0, borderBottomWidth: 5, borderRightWidth: 5, borderBottomRightRadius: 26 },
  cBL: { bottom: 0, left: 0, borderBottomWidth: 5, borderLeftWidth: 5, borderBottomLeftRadius: 26 },
  scanLine: { position: "absolute", left: 14, right: 14, top: 0 },
  qrWrap: { position: "absolute", left: 0, right: 0, alignItems: "center", justifyContent: "center" },
  imageWrap: { position: "absolute", bottom: 0, left: 0, right: 0, alignItems: "center" },

  topBar: {
    position: "absolute",
    left: 24,
    right: 24,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  brand: { fontFamily: fontFamily.display, fontSize: 22, color: colors.white, letterSpacing: -0.6 },
  skip: { backgroundColor: "rgba(255,255,255,0.18)", borderRadius: 999, paddingHorizontal: 14, paddingVertical: 7 },
  skipText: { fontFamily: fontFamily.bodySemiBold, fontSize: 13.5, color: colors.white },

  textBlock: { paddingHorizontal: 28, paddingTop: 28 },
  step: { fontFamily: fontFamily.bodyBold, fontSize: 12, letterSpacing: 0.8, textTransform: "uppercase", color: colors.primary },
  title: { fontFamily: fontFamily.display, fontSize: 27, lineHeight: 33, color: colors.ink, letterSpacing: -0.7, marginTop: 10 },
  text: { fontFamily: fontFamily.body, fontSize: 15.5, lineHeight: 23, color: colors.inkSecondary, marginTop: 10 },

  footer: {
    position: "absolute",
    left: 28,
    right: 24,
    bottom: 0,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  progress: { flexDirection: "row", gap: 6 },
  segment: { width: 26, height: 6, borderRadius: 3, backgroundColor: colors.border, overflow: "hidden" },
  segmentFill: { position: "absolute", top: 0, right: 0, bottom: 0, left: 0, backgroundColor: colors.primary },
  nextBtn: {
    height: 60,
    minWidth: 60,
    borderRadius: 30,
    backgroundColor: colors.primary,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    shadowColor: colors.primary,
    shadowOpacity: 0.35,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 6 },
    elevation: 8,
  },
  nextBtnWide: { paddingHorizontal: 24 },
  nextText: { fontFamily: fontFamily.bodySemiBold, fontSize: 16, color: colors.white },
});
