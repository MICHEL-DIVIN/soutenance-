import { useCallback, useRef, useState } from "react";
import {
  FlatList,
  NativeScrollEvent,
  NativeSyntheticEvent,
  Pressable,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { LinearGradient } from "expo-linear-gradient";
import { router } from "expo-router";
import { CalendarDays, FileText, LucideIcon, QrCode } from "lucide-react-native";
import { useOnboarding } from "@/lib/onboarding";
import { Button } from "@/components/Button";
import { colors } from "@/theme/colors";
import { fontFamily, fontSize } from "@/theme/typography";

type Slide = {
  id: string;
  icon: LucideIcon;
  gradient: readonly [string, string];
  title: string;
  description: string;
};

// Même recette que components/OnboardingScreen.tsx dans GestionBiblio :
// grande zone illustrée en haut (~45% de l'écran), pastilles de pagination,
// titre + description, puis un bouton d'action en pied de page. L'image de
// couverture y est une vraie photo éditoriale ; eduKa n'en a pas dans un
// registre pertinent pour ces trois écrans, donc chaque diapositive prend
// une grande icône sur fond dégradé plutôt que de forcer une image
// thématiquement décalée.
const SLIDES: Slide[] = [
  {
    id: "emploi",
    icon: CalendarDays,
    gradient: ["#2FB6D9", "#1C7A94"],
    title: "Votre emploi du temps, toujours à portée de main",
    description: "Consultez vos séances par jour, avec salle et enseignant — plus besoin d'attendre un affichage papier.",
  },
  {
    id: "justif",
    icon: FileText,
    gradient: ["#F0A02E", "#C97812"],
    title: "Justifiez vos absences en un instant",
    description: "Envoyez votre justificatif depuis votre téléphone et suivez son statut, où que vous soyez.",
  },
  {
    id: "scan",
    icon: QrCode,
    gradient: ["#12C48B", "#0B7A54"],
    title: "Scannez, votre présence est validée",
    description: "Un QR affiché en salle suffit à confirmer votre présence, séance par séance.",
  },
];

export default function OnboardingScreen() {
  const { width } = useWindowDimensions();
  const { markSeen } = useOnboarding();
  const listRef = useRef<FlatList<Slide>>(null);
  const [active, setActive] = useState(0);

  const onMomentumScrollEnd = useCallback(
    (e: NativeSyntheticEvent<NativeScrollEvent>) => {
      setActive(Math.round(e.nativeEvent.contentOffset.x / width));
    },
    [width]
  );

  const finish = () => {
    markSeen();
    router.replace("/(auth)/connexion");
  };

  const next = () => {
    if (active < SLIDES.length - 1) {
      const nextIndex = active + 1;
      // scrollToOffset seul ne suffit pas : sur web, onMomentumScrollEnd ne se
      // déclenche pas de façon fiable pour un scroll programmatique — on avance
      // l'état directement plutôt que d'attendre un événement de scroll.
      listRef.current?.scrollToOffset({ offset: nextIndex * width, animated: true });
      setActive(nextIndex);
    } else {
      finish();
    }
  };

  return (
    <SafeAreaView style={styles.safe} edges={["top", "bottom"]}>
      <FlatList
        ref={listRef}
        data={SLIDES}
        keyExtractor={(s) => s.id}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        onMomentumScrollEnd={onMomentumScrollEnd}
        style={styles.list}
        renderItem={({ item }) => (
          <View style={{ width, height: HERO_HEIGHT + 40, justifyContent: "center" }}>
            <LinearGradient colors={item.gradient} style={styles.hero}>
              <item.icon size={104} color="rgba(255,255,255,0.92)" strokeWidth={1.4} />
            </LinearGradient>
          </View>
        )}
      />

      <View style={styles.dots}>
        {SLIDES.map((s, i) => (
          <View key={s.id} style={[styles.dot, i === active && styles.dotActive]} />
        ))}
      </View>

      <View style={styles.textBlock}>
        <Text style={styles.title}>{SLIDES[active].title}</Text>
        <Text style={styles.description}>{SLIDES[active].description}</Text>
      </View>

      <View style={styles.footer}>
        <Button label={active === SLIDES.length - 1 ? "Commencer" : "Suivant"} onPress={next} />
        {active < SLIDES.length - 1 && (
          <Pressable onPress={finish} style={styles.skip} hitSlop={8}>
            <Text style={styles.skipText}>Passer</Text>
          </Pressable>
        )}
      </View>
    </SafeAreaView>
  );
}

const HERO_HEIGHT = 300;

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.paper },
  list: { flexGrow: 0 },
  hero: {
    marginHorizontal: 20,
    height: HERO_HEIGHT,
    borderRadius: 28,
    alignItems: "center",
    justifyContent: "center",
  },
  dots: { flexDirection: "row", justifyContent: "center", alignItems: "center", gap: 6, marginTop: 8 },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.border },
  dotActive: { width: 20, backgroundColor: colors.accent },
  textBlock: { paddingHorizontal: 28, marginTop: 20, alignItems: "center" },
  title: {
    fontFamily: fontFamily.displayExtraBold,
    fontSize: fontSize.xl,
    color: colors.ink,
    textAlign: "center",
  },
  description: {
    fontFamily: fontFamily.body,
    fontSize: fontSize.sm,
    color: colors.inkMuted,
    textAlign: "center",
    marginTop: 10,
    lineHeight: 20,
  },
  footer: { paddingHorizontal: 24, paddingTop: 24, paddingBottom: 8, gap: 14 },
  skip: { alignItems: "center" },
  skipText: { fontFamily: fontFamily.bodyMedium, fontSize: fontSize.sm, color: colors.inkMuted },
});
