import { Pressable, StyleSheet, Text, View } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { ArrowRight, LucideIcon } from "lucide-react-native";
import { radius } from "@/theme/layout";
import { fontFamily, fontSize } from "@/theme/typography";

// Même recette que components/ui/FeaturedChallengeCard.tsx dans
// GestionBiblio : carte dégradée, colonne de texte (kicker/titre/sous-titre
// + CTA pilule) à gauche, icône décorative à droite plutôt qu'une photo —
// eduKa n'a pas de banque d'illustrations éditoriales comme une appli de
// lecture, une icône thématique suffit à occuper cet espace honnêtement.
export function HeroSlideCard({
  kicker,
  title,
  subtitle,
  ctaLabel,
  icon: Icon,
  gradient,
  onPress,
}: {
  kicker: string;
  title: string;
  subtitle: string;
  ctaLabel: string;
  icon: LucideIcon;
  gradient: readonly [string, string];
  onPress: () => void;
}) {
  return (
    <LinearGradient colors={gradient} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.card}>
      <View style={styles.textCol}>
        <Text style={styles.kicker}>{kicker}</Text>
        <Text style={styles.title} numberOfLines={2}>
          {title}
        </Text>
        <Text style={styles.subtitle} numberOfLines={1}>
          {subtitle}
        </Text>
        <Pressable style={styles.cta} onPress={onPress}>
          <Text style={styles.ctaText}>{ctaLabel}</Text>
          <ArrowRight size={14} color="#0F172A" />
        </Pressable>
      </View>
      <View style={styles.iconWrap}>
        <Icon size={56} color="rgba(255,255,255,0.28)" strokeWidth={1.5} />
      </View>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: radius.lg,
    padding: 18,
    flexDirection: "row",
    alignItems: "flex-end",
    minHeight: 150,
    overflow: "hidden",
  },
  textCol: { flex: 1, paddingRight: 8, gap: 3 },
  kicker: {
    fontFamily: fontFamily.bodyBold,
    fontSize: 11,
    letterSpacing: 0.8,
    color: "rgba(255,255,255,0.85)",
    textTransform: "uppercase",
  },
  title: { fontFamily: fontFamily.displaySemiBold, fontSize: fontSize.lg, color: "#FFFFFF" },
  subtitle: { fontFamily: fontFamily.body, fontSize: fontSize.xs, color: "rgba(255,255,255,0.85)" },
  cta: {
    marginTop: 10,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    alignSelf: "flex-start",
    backgroundColor: "#FFFFFF",
    borderRadius: radius.pill,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  ctaText: { fontFamily: fontFamily.bodySemiBold, fontSize: 12, color: "#0F172A" },
  iconWrap: { position: "absolute", right: 8, bottom: 8 },
});
