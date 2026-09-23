import { StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import Svg, { Path } from "react-native-svg";
import { ENCRE_SIGNATURE, EPAISSEUR_SIGNATURE } from "@/components/PadSignature";
import { formatCourt } from "@/lib/dates";
import { HAUTEUR_SIGNATURE, LARGEUR_SIGNATURE, cheminSvg, type SignatureManuscrite } from "@/lib/signature";
import { colors } from "@/theme/colors";
import { radius } from "@/theme/layout";
import { fontFamily } from "@/theme/typography";

/** Bloc « signature » au bas d'une fiche signée : le tracé au-dessus d'une ligne, puis le nom, la date et la référence. */
export function BlocSignature({ signature, nom, date, reference }: { signature: SignatureManuscrite; nom: string; date: string | null; reference: string | null }) {
  return (
    <View style={styles.bloc}>
      <View style={styles.entete}>
        <Ionicons name="pencil" size={12} color={colors.inkMuted} />
        <Text style={styles.etiquette}>Signature de l&apos;enseignant</Text>
      </View>
      <View style={styles.trace}>
        <View style={{ height: 78, aspectRatio: LARGEUR_SIGNATURE / HAUTEUR_SIGNATURE }}>
          <Svg width="100%" height="100%" viewBox={`0 0 ${LARGEUR_SIGNATURE} ${HAUTEUR_SIGNATURE}`}>
            <Path d={cheminSvg(signature.traits)} fill="none" stroke={ENCRE_SIGNATURE} strokeWidth={EPAISSEUR_SIGNATURE} strokeLinecap="round" strokeLinejoin="round" />
          </Svg>
        </View>
      </View>
      <Text style={styles.meta}>
        {nom}
        {date ? ` · signée le ${formatCourt(date)}` : ""}
        {reference ? ` · Réf. ${reference}` : ""}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  bloc: { marginTop: 12, backgroundColor: colors.white, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, paddingHorizontal: 14, paddingVertical: 10 },
  entete: { flexDirection: "row", alignItems: "center", gap: 5 },
  etiquette: { fontFamily: fontFamily.bodyBold, fontSize: 10.5, color: colors.inkMuted, textTransform: "uppercase", letterSpacing: 0.7 },
  trace: { marginTop: 4, borderBottomWidth: 1, borderBottomColor: colors.border, paddingBottom: 2 },
  meta: { fontFamily: fontFamily.body, fontSize: 12, color: colors.inkMuted, marginTop: 6 },
});
