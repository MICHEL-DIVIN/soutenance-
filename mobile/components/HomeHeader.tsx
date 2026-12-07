import { useRef } from "react";
import { Animated, Easing, Pressable, StyleSheet, Text, View } from "react-native";
import { Avatar } from "@/components/Avatar";
import { EduBell } from "@/components/EduIcons";
import { colors } from "@/theme/colors";
import { SCREEN_PADDING } from "@/theme/layout";
import { fontFamily } from "@/theme/typography";

// En-tête de l'accueil eduKa : la date du jour et la classe en surtitre,
// le prénom en grand ; à droite une seule capsule blanche qui réunit la
// cloche (compteur de non lues) et la photo de profil. Fixé en haut, fine
// bordure dès que le contenu défile dessous.
export const HOME_HEADER_TOOLBAR_H = 72;

/** Petit étirement de la capsule au clic - pas un panneau, juste un
 * retour tactile - avant d'ouvrir les notifications. */
function useCapsuleStretch(onDone: () => void) {
  const scale = useRef(new Animated.Value(1)).current;
  const play = () => {
    Animated.sequence([
      Animated.timing(scale, { toValue: 1.14, duration: 90, easing: Easing.out(Easing.quad), useNativeDriver: true }),
      Animated.timing(scale, { toValue: 1, duration: 180, easing: Easing.out(Easing.back(2)), useNativeDriver: true }),
    ]).start();
    setTimeout(onDone, 90);
  };
  return { scale, play };
}

const WEEKDAYS = ["Dimanche", "Lundi", "Mardi", "Mercredi", "Jeudi", "Vendredi", "Samedi"];
const MONTHS = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."];

export function HomeHeader({
  nom,
  prenom,
  classe,
  photoUri,
  unreadCount,
  scrolled,
  onPressAvatar,
  onPressNotif,
}: {
  nom: string;
  prenom: string;
  classe?: string | null;
  photoUri?: string | null;
  unreadCount: number;
  scrolled: boolean;
  onPressAvatar: () => void;
  onPressNotif: () => void;
}) {
  const now = new Date();
  const dateLabel = `${WEEKDAYS[now.getDay()]} ${now.getDate()} ${MONTHS[now.getMonth()]}`;
  // Salutation selon l'heure : « Bonsoir » à partir de 18 h.
  const salutation = now.getHours() >= 18 ? "Bonsoir" : "Bonjour";
  const { scale, play } = useCapsuleStretch(onPressNotif);

  return (
    <View style={[styles.bar, scrolled && styles.barScrolled]}>
      <View style={styles.textBlock}>
        <View style={styles.eyebrowRow}>
          <View style={styles.eyebrowDot} />
          <Text style={styles.eyebrow} numberOfLines={1}>
            {dateLabel}
            {classe ? ` · ${classe}` : ""}
          </Text>
        </View>
        <Text style={styles.hello} numberOfLines={1}>
          {salutation} <Text style={styles.name}>{prenom}</Text>
        </Text>
      </View>

      <Animated.View style={[styles.capsule, { transform: [{ scaleX: scale }] }]}>
        <Pressable
          onPress={play}
          hitSlop={6}
          accessibilityRole="button"
          accessibilityLabel={unreadCount > 0 ? `Notifications, ${unreadCount} non lues` : "Notifications"}
          style={({ pressed }) => [styles.bellBtn, pressed && styles.pressed]}
        >
          <EduBell size={22} color={colors.ink} />
          {unreadCount > 0 && (
            <View style={styles.count}>
              <Text style={styles.countText}>{unreadCount > 9 ? "9+" : unreadCount}</Text>
            </View>
          )}
        </Pressable>
        <Pressable
          onPress={onPressAvatar}
          accessibilityRole="button"
          accessibilityLabel="Mon profil"
          style={({ pressed }) => pressed && styles.pressed}
        >
          <Avatar name={`${prenom} ${nom}`} uri={photoUri} size={40} />
        </Pressable>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    height: HOME_HEADER_TOOLBAR_H,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: SCREEN_PADDING,
    backgroundColor: colors.paper,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: "transparent",
  },
  barScrolled: { borderBottomColor: "rgba(115, 118, 134, 0.15)" },
  textBlock: { flex: 1, minWidth: 0 },
  eyebrowRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  eyebrowDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.primary },
  eyebrow: { flexShrink: 1, fontFamily: fontFamily.bodySemiBold, fontSize: 12, color: colors.primary, letterSpacing: 0.2 },
  hello: { fontFamily: fontFamily.bodyMedium, fontSize: 22, color: colors.inkSecondary, marginTop: 2, letterSpacing: -0.4 },
  name: { fontFamily: fontFamily.display, color: colors.ink },
  capsule: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    padding: 4,
    paddingLeft: 6,
    borderRadius: 999,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.borderLight,
  },
  bellBtn: { width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center" },
  count: {
    position: "absolute",
    top: 3,
    right: 1,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    paddingHorizontal: 4,
    backgroundColor: colors.danger,
    borderWidth: 2,
    borderColor: colors.surface,
    alignItems: "center",
    justifyContent: "center",
  },
  countText: { fontFamily: fontFamily.bodyBold, fontSize: 9.5, color: colors.white },
  pressed: { opacity: 0.8 },
});
