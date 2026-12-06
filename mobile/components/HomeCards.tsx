import { useState } from "react";
import { Image, LayoutChangeEvent, Pressable, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { EduArrow } from "@/components/EduIcons";
import { colors } from "@/theme/colors";
import { fontFamily } from "@/theme/typography";

// Cartes 2 et 3 du carrousel de l'accueil, sur le même fond vert que la première : le contenu à
// gauche, l'illustration détourée en bas à droite qui déborde des bords (la
// carte, arrondie et overflow hidden, masque ses coupures), comme les autres
// cartes d'action de l'accueil.
export const HOME_CARD_HEIGHT = 176;

const IMG_ATTENDANCE = require("../assets/images/hero_student_attendance.png");
const IMG_ATTENDANCE_RATIO = 900 / 647;
const IMG_JUSTIFY = require("../assets/images/hero_student_justification.png");
const IMG_JUSTIFY_RATIO = 900 / 655;
const IMG_BLEED = 18;

/** Halo vert clair derrière les illustrations des trois cartes du carrousel (sur le fond vert de la carte). */
export const HALO = `${colors.primaryLight}8C`;

const BLANC_DOUX = "rgba(255,255,255,0.88)";

/** Sous-ensemble de StatutPresence utile au rail : pas d'état "en attente de sync" (backend réel, confirmation immédiate). */
export type RailStatus = "present" | "absent" | "justifie";

const RAIL_DOT: Record<RailStatus, { dot: string; bg: string }> = {
  present: { dot: colors.success, bg: colors.successSoft },
  absent: { dot: "#E11D48", bg: "#FFE4E6" },
  justifie: { dot: colors.violet, bg: colors.violetSoft },
};

function rateTone(rate: number | null) {
  if (rate === null) return { bg: colors.surfaceMuted, fg: colors.inkMuted };
  if (rate >= 95) return { bg: colors.successSoft, fg: colors.successInk };
  if (rate >= 80) return { bg: colors.primarySoftStrong, fg: colors.primaryDark };
  return { bg: colors.warningSoft, fg: colors.warningInk };
}

/** Illustration dimensionnée d'après la largeur réelle de la carte (le web
 * ignore une largeur en % sur une image en position absolue). */
export function Illustration({
  source,
  ratio,
  cardWidth,
  part = 0.6,
  debord = IMG_BLEED,
}: {
  source: number;
  ratio: number;
  cardWidth: number;
  /** Part de la largeur de la carte occupée par l'illustration. */
  part?: number;
  /** Débord hors de la carte, en bas et à droite : 18 pour un personnage que la carte peut rogner, moins pour une illustration à montrer entière. */
  debord?: number;
}) {
  if (cardWidth === 0) return null;
  const width = Math.round(cardWidth * part);
  const height = Math.round(width / ratio);
  // Halo vert très clair derrière l'illustration : il la détache du fond blanc (et fait ressortir les vêtements sombres).
  const d = Math.round(width * 1.05);
  return (
    <>
      <View
        pointerEvents="none"
        style={[styles.halo, { width: d, height: d, borderRadius: d / 2, right: -debord + (width - d) / 2, bottom: -debord + (height - d) / 2 }]}
      />
      <Image source={source} style={[styles.illustration, { width, height, right: -debord, bottom: -debord }]} resizeMode="contain" />
    </>
  );
}

export function useCardWidth() {
  const [width, setWidth] = useState(0);
  return [width, (e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width)] as const;
}

/** Nombre de points du rail : ce qui tient à côté de l'illustration. */
const RAIL_DOTS = 8;

export function AttendanceRailCard({
  semester,
  rate,
  sessions,
  recent,
  onPress,
}: {
  semester: string;
  rate: number | null;
  sessions: number;
  /** Statuts des dernières séances, de la plus ancienne à la plus récente. */
  recent: RailStatus[];
  onPress: () => void;
}) {
  const tone = rateTone(rate);
  const verdict = rate === null ? "Pas encore de séance" : rate >= 95 ? "Excellent" : rate >= 80 ? "Bon rythme" : "À surveiller";
  const dots = recent.slice(-RAIL_DOTS);
  const [cardWidth, onLayout] = useCardWidth();

  return (
    <Pressable
      onPress={onPress}
      onLayout={onLayout}
      accessibilityRole="button"
      style={({ pressed }) => [styles.card, pressed && styles.pressed]}
    >
      <Illustration source={IMG_ATTENDANCE} ratio={IMG_ATTENDANCE_RATIO} cardWidth={cardWidth} />

      <View style={styles.textCol}>
        <Text style={styles.eyebrow}>Assiduité {semester}</Text>
        <View style={styles.bigRow}>
          <Text style={styles.big}>{rate === null ? "-" : `${rate}%`}</Text>
          <View style={[styles.verdict, { backgroundColor: tone.bg }]}>
            <Text style={[styles.verdictText, { color: tone.fg }]} numberOfLines={1}>
              {verdict}
            </Text>
          </View>
        </View>

        <Text style={styles.railLabel} numberOfLines={1}>
          {dots.length > 0 ? `${sessions} séance${sessions > 1 ? "s" : ""} · dernières :` : "Aucune séance passée"}
        </Text>
        <View style={styles.rail}>
          <View style={styles.railLine} />
          {dots.map((s, i) => {
            const last = i === dots.length - 1;
            return (
              <View
                key={i}
                style={[
                  styles.railDot,
                  { backgroundColor: RAIL_DOT[s].dot },
                  last && [styles.railDotLast, { borderColor: RAIL_DOT[s].bg }],
                ]}
              />
            );
          })}
        </View>
      </View>

      <View style={styles.link}>
        <Text style={styles.linkText}>Mes présences</Text>
        <EduArrow size={16} color={colors.primary} />
      </View>
    </Pressable>
  );
}

export function JustifyFrameCard({
  count,
  items,
  onPress,
}: {
  count: number;
  items: { subject: string; when: string }[];
  onPress: () => void;
}) {
  const none = count === 0;
  const [cardWidth, onLayout] = useCardWidth();
  return (
    <Pressable
      onPress={onPress}
      onLayout={onLayout}
      accessibilityRole="button"
      style={({ pressed }) => [styles.card, pressed && styles.pressed]}
    >
      <Illustration source={IMG_JUSTIFY} ratio={IMG_JUSTIFY_RATIO} cardWidth={cardWidth} />

      <View style={styles.textCol}>
        <Text style={styles.eyebrow}>Justifications</Text>
        <View style={styles.justifyRow}>
          <View style={styles.frame}>
            <View style={[styles.corner, styles.cTL]} />
            <View style={[styles.corner, styles.cTR]} />
            <View style={[styles.corner, styles.cBR]} />
            <View style={[styles.corner, styles.cBL]} />
            {none ? (
              <Ionicons name="checkmark" size={26} color={colors.white} />
            ) : (
              <Text style={styles.frameCount}>{count}</Text>
            )}
          </View>
          <Text style={styles.justifyTitle} numberOfLines={2}>
            {none ? "Rien à justifier" : `absence${count > 1 ? "s" : ""} à justifier`}
          </Text>
        </View>
        {none ? (
          <Text style={styles.muted} numberOfLines={1}>
            Absences couvertes
          </Text>
        ) : (
          items.slice(0, 1).map((it, i) => (
            <View key={i} style={styles.absRow}>
              <View style={styles.absDot} />
              <Text style={styles.absText} numberOfLines={1}>
                {it.subject} · {it.when}
              </Text>
            </View>
          ))
        )}
      </View>

      <View style={styles.solidBtn}>
        <Text style={styles.solidBtnText}>{none ? "Mes présences" : "Justifier"}</Text>
        <EduArrow size={15} color={colors.primary} strokeWidth={2.5} />
      </View>
    </Pressable>
  );
}

const FRAME = 50;
const CORNER = 14;

const styles = StyleSheet.create({
  card: {
    flex: 1,
    minHeight: HOME_CARD_HEIGHT,
    borderRadius: 20,
    padding: 16,
    justifyContent: "space-between",
    alignItems: "flex-start",
    overflow: "hidden",
    backgroundColor: colors.primary,
  },
  pressed: { opacity: 0.94 },
  // Illustration détourée, grande, calée en bas à droite et débordante.
  halo: { position: "absolute", backgroundColor: HALO },
  illustration: { position: "absolute", right: -IMG_BLEED, bottom: -IMG_BLEED },
  // Colonne de contenu : s'arrête avant le personnage.
  textCol: { width: "58%" },
  eyebrow: {
    fontFamily: fontFamily.bodyBold,
    fontSize: 11,
    letterSpacing: 0.8,
    textTransform: "uppercase",
    color: BLANC_DOUX,
  },
  bigRow: { flexDirection: "row", alignItems: "center", flexWrap: "wrap", columnGap: 8, marginTop: 2 },
  big: { fontFamily: fontFamily.display, fontSize: 34, color: colors.white, letterSpacing: -1 },
  verdict: { borderRadius: 999, paddingHorizontal: 9, paddingVertical: 3 },
  verdictText: { fontFamily: fontFamily.bodySemiBold, fontSize: 11.5 },
  railLabel: { fontFamily: fontFamily.bodyMedium, fontSize: 12, color: BLANC_DOUX, marginTop: 8, marginBottom: 4 },
  rail: { height: 18, flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  railLine: { position: "absolute", left: 4, right: 4, height: 2, backgroundColor: "rgba(255,255,255,0.35)", borderRadius: 1 },
  railDot: { width: 11, height: 11, borderRadius: 6, borderWidth: 2, borderColor: colors.white },
  railDotLast: { width: 18, height: 18, borderRadius: 9, borderWidth: 4 },
  muted: { fontFamily: fontFamily.body, fontSize: 12.5, color: BLANC_DOUX, marginTop: 6 },
  link: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    backgroundColor: colors.surface,
    borderRadius: 999,
    paddingVertical: 7,
    paddingHorizontal: 12,
  },
  linkText: { fontFamily: fontFamily.bodySemiBold, fontSize: 13.5, color: colors.primary },

  justifyRow: { flexDirection: "row", alignItems: "center", gap: 10, marginTop: 8 },
  frame: { width: FRAME, height: FRAME, alignItems: "center", justifyContent: "center" },
  corner: { position: "absolute", width: CORNER, height: CORNER, borderColor: colors.white },
  cTL: { top: 0, left: 0, borderTopWidth: 3, borderLeftWidth: 3, borderTopLeftRadius: 10 },
  cTR: { top: 0, right: 0, borderTopWidth: 3, borderRightWidth: 3, borderTopRightRadius: 10 },
  cBR: { bottom: 0, right: 0, borderBottomWidth: 3, borderRightWidth: 3, borderBottomRightRadius: 10 },
  cBL: { bottom: 0, left: 0, borderBottomWidth: 3, borderLeftWidth: 3, borderBottomLeftRadius: 10 },
  frameCount: { fontFamily: fontFamily.display, fontSize: 26, color: colors.white, letterSpacing: -1 },
  justifyTitle: { flex: 1, fontFamily: fontFamily.bodyBold, fontSize: 15, lineHeight: 19, color: colors.white },
  absRow: { flexDirection: "row", alignItems: "center", gap: 6, marginTop: 8 },
  absDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.white },
  absText: { flex: 1, fontFamily: fontFamily.bodyMedium, fontSize: 12.5, color: colors.white },
  solidBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: colors.white,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  solidBtnText: { fontFamily: fontFamily.bodySemiBold, fontSize: 13, color: colors.primary },
});
