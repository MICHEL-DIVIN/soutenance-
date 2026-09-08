import { Image, StyleSheet, Text, View } from "react-native";
import { colors } from "@/theme/colors";
import { fontFamily, fontSize } from "@/theme/typography";

// Même recette que components/auth/premium/PremiumAuthHero.tsx dans
// GestionBiblio : image circulaire cerclée d'un anneau teinté à l'accent,
// titre en gras centré, sous-titre discret en dessous.
const HERO_IMAGE = require("../assets/images/auth_hero.png");

export function AuthHero({ title, subtitle }: { title: string; subtitle: string }) {
  return (
    <View style={styles.wrap}>
      <View style={styles.imageRing}>
        <Image source={HERO_IMAGE} style={styles.image} resizeMode="cover" />
      </View>
      <Text style={styles.title}>{title}</Text>
      <Text style={styles.subtitle}>{subtitle}</Text>
    </View>
  );
}

const IMAGE_SIZE = 148;

const styles = StyleSheet.create({
  wrap: { alignItems: "center", marginBottom: 8 },
  imageRing: {
    width: IMAGE_SIZE,
    height: IMAGE_SIZE,
    borderRadius: IMAGE_SIZE / 2,
    overflow: "hidden",
    borderWidth: 2,
    borderColor: colors.accentSoft,
    marginBottom: 16,
  },
  image: { width: "100%", height: "100%" },
  title: {
    fontFamily: fontFamily.displaySemiBold,
    fontSize: fontSize.hero,
    color: colors.ink,
    textAlign: "center",
  },
  subtitle: {
    fontFamily: fontFamily.body,
    fontSize: fontSize.sm,
    color: colors.inkMuted,
    textAlign: "center",
    marginTop: 8,
    maxWidth: 280,
    lineHeight: 19,
  },
});
