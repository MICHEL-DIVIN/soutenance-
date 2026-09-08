import { useCallback, useEffect, useRef, useState } from "react";
import {
  FlatList,
  NativeScrollEvent,
  NativeSyntheticEvent,
  StyleSheet,
  View,
  useWindowDimensions,
} from "react-native";
import { LucideIcon } from "lucide-react-native";
import { HeroSlideCard } from "@/components/HeroSlideCard";
import { colors } from "@/theme/colors";

export type HeroSlide = {
  id: string;
  kicker: string;
  title: string;
  subtitle: string;
  ctaLabel: string;
  icon: LucideIcon;
  gradient: readonly [string, string];
  onPress: () => void;
};

const AUTO_MS = 4800;
const GAP = 12;
const SCREEN_PADDING = 20;

// Même mécanique que components/home/HeroCarousel.tsx dans GestionBiblio :
// FlatList horizontal à ancrage (snap), défilement automatique toutes les
// 4,8s, pastilles de pagination.
export function HeroCarousel({ slides }: { slides: HeroSlide[] }) {
  const { width } = useWindowDimensions();
  const slideWidth = Math.max(0, width - SCREEN_PADDING * 2);
  const snapUnit = slideWidth + GAP;
  const listRef = useRef<FlatList<HeroSlide>>(null);
  const indexRef = useRef(0);
  const [active, setActive] = useState(0);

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
      scrollToIndex((indexRef.current + 1) % slides.length);
    }, AUTO_MS);
    return () => clearInterval(id);
  }, [snapUnit, slides.length, scrollToIndex]);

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

  if (slideWidth <= 0) return null;

  return (
    <View>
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
        onMomentumScrollEnd={onMomentumScrollEnd}
        renderItem={({ item }) => (
          <View style={{ width: slideWidth, marginRight: GAP }}>
            <HeroSlideCard
              kicker={item.kicker}
              title={item.title}
              subtitle={item.subtitle}
              ctaLabel={item.ctaLabel}
              icon={item.icon}
              gradient={item.gradient}
              onPress={item.onPress}
            />
          </View>
        )}
      />
      <View style={styles.dots}>
        {slides.map((s, i) => (
          <View key={s.id} style={[styles.dot, i === active && styles.dotActive]} />
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  dots: { flexDirection: "row", justifyContent: "center", alignItems: "center", gap: 6, marginTop: 12 },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.border },
  dotActive: { width: 18, backgroundColor: colors.accent },
});
