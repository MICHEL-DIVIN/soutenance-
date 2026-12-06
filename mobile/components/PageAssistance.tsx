import { StyleSheet, Text } from "react-native";
import { ScreenHeader } from "@/components/ScreenHeader";
import { Carte, Ecran } from "@/components/Ui";
import { TITRES_ASSISTANCE, texteAssistance, type PageAssistance } from "@/lib/assistance";
import { useSession } from "@/lib/session";
import { colors } from "@/theme/colors";
import { fontFamily } from "@/theme/typography";

/** Page plein écran (avec bouton retour) pour les contenus d'assistance du profil : aide, confidentialité, à propos. */
export function PageAssistanceEcran({ page }: { page: PageAssistance }) {
  const { profil } = useSession();
  return (
    <Ecran bas={40}>
      <ScreenHeader back title={TITRES_ASSISTANCE[page]} />
      <Carte>
        <Text style={styles.texte}>{texteAssistance(page, profil?.role)}</Text>
      </Carte>
    </Ecran>
  );
}

const styles = StyleSheet.create({
  texte: { fontFamily: fontFamily.body, fontSize: 15, color: colors.inkSecondary, lineHeight: 23 },
});
