import { ReactNode, useCallback, useEffect, useRef, useState } from "react";
import {
  FlatList,
  Image,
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
import { EduArrow } from "@/components/EduIcons";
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
  brand: [colors.primaryDark],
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
    const id = setInterval(() => scrollToIndex((indexRef.current + 1) % slides.length), AUTO_MS);
    return () => clearInterval(id);
  }, [snapUnit, slides.length, scrollToIndex]);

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
        onMomentumScrollEnd={onMomentumScrollEnd}
        nestedScrollEnabled
        style={styles.list}
      />
      <View style={styles.dots}>
        {slides.map((s, i) => (
          <View
            key={s.id}
            style={[
              styles.dot,
              i === active ? styles.dotActive : styles.dotInactive,
              i === active && { backgroundColor: s.accent },
            ]}
          />
        ))}
      </View>
    </View>
  );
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

  return (
    <View style={[styles.card, { backgroundColor: slide.gradient?.[0] ?? colors.primaryDark }]}>
      <View style={styles.textCol}>
        <Text style={[styles.kicker, slide.badge && styles.kickerWithBadge]} numberOfLines={1}>
          {slide.kicker}
        </Text>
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
          <Image
            source={slide.image}
            style={[styles.heroImageLandscape, { width: imgW, height: imgH, right: -debord, bottom: -debord }]}
            resizeMode="contain"
          />
        ) : (
          <Image source={slide.image} style={styles.heroImage} resizeMode="contain" />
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
  kicker: {
    fontFamily: fontFamily.bodySemiBold,
    fontSize: 11,
    color: "rgba(255,255,255,0.88)",
    textTransform: "uppercase",
    letterSpacing: 0.8,
    marginBottom: 6,
  },
  kickerWithBadge: { paddingRight: 28 },
  title: { fontFamily: fontFamily.bodyBold, fontSize: 18, color: "#FFFFFF", lineHeight: 24, marginBottom: 6 },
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
