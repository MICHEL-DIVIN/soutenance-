import { Pressable, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { EduArrow } from "@/components/EduIcons";
import { HOME_CARD_HEIGHT, Illustration, useCardWidth } from "@/components/HomeCards";
import { rateTone } from "@/components/SubjectGrid";
import { colors } from "@/theme/colors";
import { fontFamily } from "@/theme/typography";

// Cartes 2 et 3 du carrousel de l'accueil enseignant, sur fond blanc comme celles de l'étudiant
// (mêmes gabarits : surtitre, grand chiffre, pied de carte). La carte des fiches porte son illustration détourée, placée comme
// celles de l'accueil étudiant ; la carte d'assiduité garde un pictogramme en filigrane.
const IMG_FICHES = require("../assets/images/hero_enseignant_fiches.png");
const IMG_FICHES_RATIO = 900 / 537;

/** Rail des dernières séances : un point par séance, coloré selon son taux de présence. */
const RAIL_DOTS = 8;

function tonPoint(taux: number) {
  if (taux >= 80) return colors.success;
  if (taux >= 60) return colors.warning;
  return colors.danger;
}

/** CU27 - Assiduité de mes cours : taux de présence du semestre et rail des dernières séances effectuées. */
export function AssiduiteCoursCard({
  semestre,
  taux,
  seances,
  recentes,
  onPress,
}: {
  semestre: string;
  taux: number | null;
  seances: number;
  /** Taux de présence (%) des dernières séances effectuées, de la plus ancienne à la plus récente. */
  recentes: number[];
  onPress: () => void;
}) {
  const ton = rateTone(taux);
  const verdict = taux === null ? "Pas encore de séance" : taux >= 95 ? "Excellent" : taux >= 80 ? "Bon rythme" : "À surveiller";
  const points = recentes.slice(-RAIL_DOTS);

  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={({ pressed }) => [styles.card, pressed && styles.pressed]}>
      <Ionicons name="bar-chart" size={120} color={colors.primarySoft} style={styles.filigrane} />
      <View style={styles.textCol}>
        <Text style={styles.eyebrow}>Assiduité · {semestre}</Text>
        <View style={styles.bigRow}>
          <Text style={styles.big}>{taux === null ? "-" : `${taux}%`}</Text>
          <View style={[styles.verdict, { backgroundColor: ton.bg }]}>
            <Text style={[styles.verdictText, { color: ton.fg }]} numberOfLines={1}>
              {verdict}
            </Text>
          </View>
        </View>
        <Text style={styles.railLabel} numberOfLines={1}>
          {points.length > 0 ? `${seances} séance${seances > 1 ? "s" : ""} · dernières :` : "Aucune séance effectuée"}
        </Text>
        <View style={styles.rail}>
          <View style={styles.railLine} />
          {points.map((t, i) => {
            const last = i === points.length - 1;
            return <View key={i} style={[styles.railDot, { backgroundColor: tonPoint(t) }, last && styles.railDotLast]} />;
          })}
        </View>
      </View>
      <View style={styles.link}>
        <Text style={styles.linkText}>Voir le détail</Text>
        <EduArrow size={16} color={colors.primary} />
      </View>
    </Pressable>
  );
}

const FRAME = 50;
const CORNER = 14;

/** CU7 - Fiches de cours à signer, rédigées par les délégués. */
export function FichesASignerCard({ nombre, items, onPress }: { nombre: number; items: { ue: string; quand: string }[]; onPress: () => void }) {
  const aucune = nombre === 0;
  const [largeurCarte, surLayout] = useCardWidth();
  return (
    <Pressable onPress={onPress} onLayout={surLayout} accessibilityRole="button" style={({ pressed }) => [styles.card, pressed && styles.pressed]}>
      <Illustration source={IMG_FICHES} ratio={IMG_FICHES_RATIO} cardWidth={largeurCarte} part={0.52} debord={6} />
      <View style={styles.textColIllustration}>
        <Text style={[styles.eyebrow, { color: colors.primary }]}>Fiches de cours</Text>
        <View style={styles.justifyRow}>
          <View style={styles.frame}>
            <View style={[styles.corner, styles.cTL]} />
            <View style={[styles.corner, styles.cTR]} />
            <View style={[styles.corner, styles.cBR]} />
            <View style={[styles.corner, styles.cBL]} />
            {aucune ? <Ionicons name="checkmark" size={26} color={colors.primary} /> : <Text style={styles.frameCount}>{nombre}</Text>}
          </View>
          <Text style={styles.justifyTitle} numberOfLines={2}>
            {aucune ? "Rien à signer" : `fiche${nombre > 1 ? "s" : ""} à signer`}
          </Text>
        </View>
        {aucune ? (
          <Text style={styles.muted} numberOfLines={1}>
            Tout est traité
          </Text>
        ) : (
          items.slice(0, 1).map((it, i) => (
            <View key={i} style={styles.absRow}>
              <View style={styles.absDot} />
              <Text style={styles.absText} numberOfLines={1}>
                {it.ue} · {it.quand}
              </Text>
            </View>
          ))
        )}
      </View>
      <View style={styles.solidBtn}>
        <Text style={styles.solidBtnText}>{aucune ? "Mes fiches" : "Signer"}</Text>
        <EduArrow size={15} color={colors.white} strokeWidth={2.5} />
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    flex: 1,
    minHeight: HOME_CARD_HEIGHT,
    borderRadius: 20,
    padding: 16,
    justifyContent: "space-between",
    alignItems: "flex-start",
    overflow: "hidden",
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.borderLight,
  },
  pressed: { opacity: 0.94 },
  filigrane: { position: "absolute", right: -10, bottom: -16 },
  textCol: { width: "66%" },
  // Colonne de texte de la carte à illustration : elle s'arrête avant le dessin, qui occupe le bas droit.
  textColIllustration: { width: "52%" },
  eyebrow: { fontFamily: fontFamily.bodyBold, fontSize: 11, letterSpacing: 0.8, textTransform: "uppercase", color: colors.inkMuted },
  bigRow: { flexDirection: "row", alignItems: "center", flexWrap: "wrap", columnGap: 8, marginTop: 2 },
  big: { fontFamily: fontFamily.display, fontSize: 34, color: colors.ink, letterSpacing: -1 },
  verdict: { borderRadius: 999, paddingHorizontal: 9, paddingVertical: 3 },
  verdictText: { fontFamily: fontFamily.bodySemiBold, fontSize: 11.5 },
  railLabel: { fontFamily: fontFamily.bodyMedium, fontSize: 12, color: colors.inkMuted, marginTop: 8, marginBottom: 4 },
  rail: { height: 18, flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  railLine: { position: "absolute", left: 4, right: 4, height: 2, backgroundColor: colors.border, borderRadius: 1 },
  railDot: { width: 11, height: 11, borderRadius: 6, borderWidth: 2, borderColor: colors.surface },
  railDotLast: { width: 18, height: 18, borderRadius: 9, borderWidth: 4, borderColor: colors.primarySoftStrong },
  muted: { fontFamily: fontFamily.body, fontSize: 12.5, color: colors.inkSecondary, marginTop: 6 },
  link: { flexDirection: "row", alignItems: "center", gap: 5, paddingVertical: 4, paddingRight: 8 },
  linkText: { fontFamily: fontFamily.bodySemiBold, fontSize: 13.5, color: colors.primary },

  justifyRow: { flexDirection: "row", alignItems: "center", gap: 10, marginTop: 8 },
  frame: { width: FRAME, height: FRAME, alignItems: "center", justifyContent: "center" },
  corner: { position: "absolute", width: CORNER, height: CORNER, borderColor: colors.primary },
  cTL: { top: 0, left: 0, borderTopWidth: 3, borderLeftWidth: 3, borderTopLeftRadius: 10 },
  cTR: { top: 0, right: 0, borderTopWidth: 3, borderRightWidth: 3, borderTopRightRadius: 10 },
  cBR: { bottom: 0, right: 0, borderBottomWidth: 3, borderRightWidth: 3, borderBottomRightRadius: 10 },
  cBL: { bottom: 0, left: 0, borderBottomWidth: 3, borderLeftWidth: 3, borderBottomLeftRadius: 10 },
  frameCount: { fontFamily: fontFamily.display, fontSize: 26, color: colors.primary, letterSpacing: -1 },
  justifyTitle: { flex: 1, fontFamily: fontFamily.bodyBold, fontSize: 15, lineHeight: 19, color: colors.ink },
  absRow: { flexDirection: "row", alignItems: "center", gap: 6, marginTop: 8 },
  absDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.warning },
  absText: { flex: 1, fontFamily: fontFamily.bodyMedium, fontSize: 12.5, color: colors.ink },
  solidBtn: { flexDirection: "row", alignItems: "center", gap: 6, backgroundColor: colors.primary, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 8 },
  solidBtnText: { fontFamily: fontFamily.bodySemiBold, fontSize: 13, color: colors.white },
});
