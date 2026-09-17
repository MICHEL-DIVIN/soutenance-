import { ReactNode } from "react";
import { StyleSheet, Text, View } from "react-native";
import { router } from "expo-router";
import { BackButton } from "@/components/EduIcons";
import { colors } from "@/theme/colors";
import { fontFamily } from "@/theme/typography";

export function goBack() {
  if (router.canGoBack()) router.back();
  else router.replace("/(tabs)/accueil");
}

/** En-tête d'écran : bouton retour optionnel, titre, sous-titre, action à droite. */
export function ScreenHeader({
  title,
  subtitle,
  back = false,
  right,
}: {
  title: string;
  subtitle?: string;
  back?: boolean;
  right?: ReactNode;
}) {
  return (
    <View style={styles.row}>
      {back && <BackButton onPress={goBack} />}
      <View style={styles.textWrap}>
        <Text style={styles.title} numberOfLines={1}>
          {title}
        </Text>
        {subtitle && <Text style={styles.subtitle}>{subtitle}</Text>}
      </View>
      {right}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 12, marginBottom: 18 },
  textWrap: { flex: 1 },
  title: { fontFamily: fontFamily.bodyBold, fontSize: 26, color: colors.ink, letterSpacing: -0.4 },
  subtitle: { fontFamily: fontFamily.body, fontSize: 14, color: colors.inkSecondary, marginTop: 2 },
});
