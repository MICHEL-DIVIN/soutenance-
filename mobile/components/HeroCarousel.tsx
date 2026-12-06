import { ReactNode, useCallback, useEffect, useRef, useState } from "react";
import {
  Animated,
  Easing,
  FlatList,
  ImageSourcePropType,
  ListRenderItem,
  NativeScrollEvent,
  NativeSyntheticEvent,
  Pressable,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { IoniconName } from "@/lib/icons";
import { useMouvementReduit } from "@/components/Animations";
import { EduArrow } from "@/components/EduIcons";
import { HALO } from "@/components/HomeCards";
import { colors } from "@/theme/colors";
import { SCREEN_PADDING } from "@/theme/layout";
import { fontFamily } from "@/theme/typography";

// Grosses cartes de l'accueil :
// - une seule carte visible à la fois (pas de carte suivante qui dépasse),
//   ancrage page par page, getItemLayout ;
// - défilement automatique toutes les 4,8 s, en boucle ;
// - pastille de pagination active dans la couleur d'accent de la carte ;
// - illustration détourée ancrée en bas à droite, qui déborde du bord.
// Couleurs unies (pas de dégradé).
export const HERO_GRADIENTS = {
  brand: [colors.primary],
} as const;

export const HERO_ACCENTS = {
  brand: colors.primaryLight,
} as const;

export type HeroSlide = {
  id: string;
  /** Carte entièrement personnalisée : remplace la carte photo standard. */
  content?: ReactNode;
  kicker?: string;
  title?: string;
  subtitle?: string;
  ctaLabel?: string;
  ctaIcon?: IoniconName;
  /** Séance en direct : le surtitre porte un point qui pulse. */
  live?: boolean;
  onPress?: () => void;
  image?: ImageSourcePropType;
  /** Largeur / hauteur de l'illustration. > 1 = paysage, affichée en entier. */
  imageRatio?: number;
  /** Part de la largeur de la carte occupée par une illustration paysage (0.62 par défaut). */
  imageWidth?: number;
  /**
   * Part de la largeur d'une illustration paysage que le titre et le sous-titre peuvent recouvrir (0.45 par défaut : le côté gauche de
   * l'illustration étudiante est vide). Une illustration pleine de bout en bout demande une valeur proche de 0 : le texte s'arrête avant elle.
   */
  imageChevauchement?: number;
  /** Débord de l'illustration paysage hors de la carte, en bas et à droite (18 par défaut, pensé pour un personnage que la carte peut rogner). */
  imageDebord?: number;
  gradient?: readonly string[];
  accent: string;
  /** Pastille orange en haut à droite (scans en attente de sync). */
  badge?: { icon: IoniconName; onPress: () => void; label: string };
};

const AUTO_MS = 4800;
const SLIDE_GAP = 12;
/** Débord de l'illustration paysage hors de la carte (bas et droite). */
const IMG_BLEED = 18;

export function HeroCarousel({
  slides,
  onActiveChange,
}: {
  slides: HeroSlide[];
  /** Appelé à chaque changement de carte affichée (index). */
  onActiveChange?: (index: number) => void;
}) {
  const { width: winW } = useWindowDimensions();
  const viewportW = Math.max(0, winW - SCREEN_PADDING * 2);
  // Carte pleine largeur (marges gauche/droite égales) ; l'écart sert
  // uniquement entre deux cartes, qui défilent une à une.
  const slideW = viewportW;
  const snapUnit = slideW + SLIDE_GAP;
  const listRef = useRef<FlatList<HeroSlide>>(null);
  const indexRef = useRef(0);
  const [active, setActive] = useState(0);
  // Le doigt prime sur le défilement automatique : il se met en pause pendant le glissement puis repart de zéro.
  const [relance, setRelance] = useState(0);
  const enGlissement = useRef(false);
  useEffect(() => {
    onActiveChange?.(active);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active]);

  const scrollToIndex = useCallback(
    (index: number) => {
      if (snapUnit <= 0) return;
      indexRef.current = index;
      setActive(index);
      listRef.current?.scrollToOffset({ offset: index * snapUnit, animated: true });
    },
    [snapUnit]
  );

  useEffect(() => {
    if (snapUnit <= 0 || slides.length <= 1) return;
    const id = setInterval(() => {
      if (!enGlissement.current) scrollToIndex((indexRef.current + 1) % slides.length);
    }, AUTO_MS);
    return () => clearInterval(id);
  }, [snapUnit, slides.length, scrollToIndex, relance]);

  // Si le nombre de cartes diminue (ex. plus de séance à venir), on revient
  // sur une carte existante plutôt que de pointer dans le vide.
  useEffect(() => {
    if (indexRef.current >= slides.length) scrollToIndex(0);
  }, [slides.length, scrollToIndex]);

  const onMomentumScrollEnd = useCallback(
    (e: NativeSyntheticEvent<NativeScrollEvent>) => {
      if (snapUnit <= 0) return;
      const idx = Math.round(e.nativeEvent.contentOffset.x / snapUnit);
      const clamped = Math.max(0, Math.min(idx, slides.length - 1));
      indexRef.current = clamped;
      setActive(clamped);
      enGlissement.current = false;
      setRelance((n) => n + 1);
    },
    [snapUnit, slides.length]
  );

  const renderItem: ListRenderItem<HeroSlide> = useCallback(
    ({ item }) => (
      <View style={[styles.slide, { width: slideW, marginRight: SLIDE_GAP }]}>
        {item.content ?? <FeaturedCard slide={item} cardWidth={slideW} />}
      </View>
    ),
    [slideW]
  );

  const getItemLayout = useCallback(
    (_: unknown, index: number) => ({ length: snapUnit, offset: snapUnit * index, index }),
    [snapUnit]
  );

  if (slideW <= 0) return null;

  return (
    <View style={styles.wrap}>
      <FlatList
        ref={listRef}
        data={slides}
        keyExtractor={(s) => s.id}
        horizontal
        showsHorizontalScrollIndicator={false}
        bounces={false}
        decelerationRate="fast"
        snapToInterval={snapUnit}
        snapToAlignment="start"
        disableIntervalMomentum
        renderItem={renderItem}
        getItemLayout={getItemLayout}
        onScrollBeginDrag={() => {
          enGlissement.current = true;
        }}
        onMomentumScrollEnd={onMomentumScrollEnd}
        nestedScrollEnabled
        style={styles.list}
      />
      <View style={styles.dots}>
        {slides.map((s, i) => (
          <Pressable
            key={s.id}
            onPress={() => scrollToIndex(i)}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel={`Carte ${i + 1} sur ${slides.length}`}
            accessibilityState={{ selected: i === active }}
            style={[styles.dot, i === active ? styles.dotActive : styles.dotInactive, i === active && { backgroundColor: s.accent }]}
          />
        ))}
      </View>
    </View>
  );
}

/** Léger va-et-vient vertical de l'illustration (3 s) : la carte vit sans distraire. Figé si l'on réduit les animations. */
function useFlottement(actif: boolean) {
  const p = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!actif) return;
    const boucle = Animated.loop(
      Animated.sequence([
        Animated.timing(p, { toValue: 1, duration: 3000, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
        Animated.timing(p, { toValue: 0, duration: 3000, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
      ])
    );
    boucle.start();
    return () => boucle.stop();
  }, [actif, p]);
  return p.interpolate({ inputRange: [0, 1], outputRange: [0, -5] });
}

/** Point « en direct » : il pulse doucement pendant une séance. */
function PointEnDirect() {
  const p = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const boucle = Animated.loop(
      Animated.sequence([
        Animated.timing(p, { toValue: 1, duration: 800, useNativeDriver: true }),
        Animated.timing(p, { toValue: 0, duration: 800, useNativeDriver: true }),
      ])
    );
    boucle.start();
    return () => boucle.stop();
  }, [p]);
  return <Animated.View style={[styles.live, { opacity: p.interpolate({ inputRange: [0, 1], outputRange: [1, 0.35] }) }]} />;
}

function FeaturedCard({ slide, cardWidth }: { slide: HeroSlide; cardWidth: number }) {
  // Illustration paysage (plus large que haute, ex. étudiant + ordinateur) :
  // affichée en entier en bas à droite ; le texte lui laisse la place.
  const ratio = slide.imageRatio ?? 0.78;
  const landscape = ratio > 1;
  // Grande illustration qui déborde en bas et à droite : la carte (coins
  // arrondis, overflow hidden) masque ses bords au lieu de les laisser voir.
  const imgW = Math.round(cardWidth * (slide.imageWidth ?? 0.62));
  const imgH = Math.round(imgW / ratio);
  // Le texte peut passer au-dessus de la partie gauche de l'image (fond
  // transparent, ordinateur plus bas) ; il s'arrête avant le personnage.
  const debord = slide.imageDebord ?? IMG_BLEED;
  const textReserve = landscape ? { marginRight: Math.round(imgW * (1 - (slide.imageChevauchement ?? 0.45))) - debord } : null;
  const reduit = useMouvementReduit();
  const flottement = useFlottement(!reduit && !!slide.image);
  // Halo vert derrière l'illustration, identique à celui des deux autres cartes (`Illustration`, dans HomeCards).
  const d = Math.round(imgW * 1.05);
  const halo = { width: d, height: d, borderRadius: d / 2, right: -debord + (imgW - d) / 2, bottom: -debord + (imgH - d) / 2 };

  return (
    <View style={[styles.card, { backgroundColor: slide.gradient?.[0] ?? colors.primary }]}>
      {slide.image && landscape ? <View pointerEvents="none" style={[styles.disque, halo]} /> : null}
      <View style={styles.textCol}>
        <View style={[styles.kickerPastille, slide.badge && styles.kickerWithBadge]}>
          {slide.live && <PointEnDirect />}
          <Text style={styles.kicker} numberOfLines={1}>
            {slide.kicker}
          </Text>
        </View>
        <Text style={[styles.title, textReserve]} numberOfLines={2}>
          {slide.title}
        </Text>
        <Text style={[styles.sub, textReserve]} numberOfLines={1}>
          {slide.subtitle}
        </Text>
        <Pressable
          style={({ pressed }) => [styles.cta, pressed && styles.ctaPressed]}
          onPress={slide.onPress}
          accessibilityRole="button"
        >
          <Text style={styles.ctaText}>{slide.ctaLabel}</Text>
          {slide.ctaIcon ? (
            <Ionicons name={slide.ctaIcon} size={16} color="#0F172A" />
          ) : (
            <EduArrow size={17} color="#0F172A" />
          )}
        </Pressable>
      </View>
      {slide.image ? (
        landscape ? (
          <Animated.Image
            source={slide.image}
            style={[styles.heroImageLandscape, { width: imgW, height: imgH, right: -debord, bottom: -debord, transform: [{ translateY: flottement }] }]}
            resizeMode="contain"
          />
        ) : (
          <Animated.Image source={slide.image} style={[styles.heroImage, { transform: [{ translateY: flottement }] }]} resizeMode="contain" />
        )
      ) : null}

      {slide.badge && (
        <Pressable
          onPress={slide.badge.onPress}
          style={({ pressed }) => [styles.badge, pressed && styles.ctaPressed]}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel={slide.badge.label}
        >
          <Ionicons name={slide.badge.icon} size={15} color="#FFFFFF" />
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {},
  list: { overflow: "hidden", borderRadius: 20 },
  slide: { borderRadius: 20, overflow: "hidden" },
  dots: {
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    gap: 8,
    marginTop: 12,
    paddingHorizontal: 12,
  },
  dot: { width: 7, height: 7, borderRadius: 4 },
  dotActive: { width: 20, borderRadius: 4 },
  dotInactive: { backgroundColor: "#E5E7EB" },

  card: {
    borderRadius: 20,
    padding: 18,
    flexDirection: "row",
    overflow: "hidden",
    // Même hauteur pour toutes les cartes : sinon une carte au titre sur une
    // ligne est plus basse que les autres et laisse un vide sous elle.
    minHeight: 176,
    alignItems: "flex-end",
  },
  textCol: { flex: 1, paddingRight: 4, zIndex: 2, paddingBottom: 4 },
  kickerPastille: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    maxWidth: "100%",
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    backgroundColor: "rgba(255,255,255,0.14)",
    marginBottom: 10,
  },
  kicker: {
    flexShrink: 1,
    fontFamily: fontFamily.bodySemiBold,
    fontSize: 10.5,
    color: "rgba(255,255,255,0.95)",
    textTransform: "uppercase",
    letterSpacing: 0.8,
  },
  kickerWithBadge: { marginRight: 36 },
  live: { width: 7, height: 7, borderRadius: 4, backgroundColor: colors.primaryLight },
  disque: { position: "absolute", backgroundColor: HALO },
  title: { fontFamily: fontFamily.bodyBold, fontSize: 20, color: "#FFFFFF", lineHeight: 26, marginBottom: 6, letterSpacing: -0.3 },
  sub: { fontFamily: fontFamily.body, fontSize: 12, color: "rgba(255,255,255,0.92)", marginBottom: 14 },
  cta: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    gap: 6,
    backgroundColor: "rgba(255,255,255,0.95)",
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
  },
  ctaPressed: { opacity: 0.88 },
  ctaText: { fontFamily: fontFamily.bodySemiBold, fontSize: 13, color: "#0F172A" },
  heroImage: { width: 115, height: 148, marginRight: -18, marginBottom: -18 },
  heroImageLandscape: { position: "absolute", right: -IMG_BLEED, bottom: -IMG_BLEED, zIndex: 1 },
  badge: {
    position: "absolute",
    top: 14,
    right: 14,
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: "#F59E0B",
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 2,
    borderColor: "rgba(255,255,255,0.9)",
    zIndex: 3,
  },
});
