import { useEffect, useRef, useState, type ReactNode } from "react";
import { Animated, Easing, Keyboard, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions, type GestureResponderEvent } from "react-native";
import { BlurView } from "expo-blur";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { IoniconName } from "@/lib/icons";
import { colors } from "@/theme/colors";
import { fontFamily } from "@/theme/typography";
import { ContexteClavier } from "@/lib/clavier";

const rienAFaire = () => {};

/**
 * PopupSheet : fenêtre flottante animée, utilisée à la place des feuilles du bas pour les filtres, les choix et les
 * petits formulaires.
 *
 * Comportement : l'arrière-plan se floute en fondu ; la fenêtre « sort » du point touché en grandissant (35 % → 100 %)
 * et en s'estompant, puis son contenu glisse vers le haut. La fermeture est animée aussi. La fenêtre se place sous le
 * point touché (ou au-dessus s'il n'y a pas la place), reste dans l'écran et remonte au-dessus du clavier. Sans point
 * d'appui, elle est centrée.
 *
 *   const [anchor, setAnchor] = useState<Anchor>();
 *   <Pressable onPress={(e) => { setAnchor(anchorOf(e)); setOpen(true); }}>…</Pressable>
 *   <PopupSheet visible={open} onClose={() => setOpen(false)} anchor={anchor} title="Exporter">
 *     <SheetRow icon="document-text-outline" label="PDF" hint="Pour l'impression" onPress={…} />
 *   </PopupSheet>
 */

export type Anchor = { x: number; y: number };
/** À appeler dans `onPress` : mémorise le point touché pour que la fenêtre s'ouvre à cet endroit. */
export const anchorOf = (e?: GestureResponderEvent): Anchor | undefined => (e ? { x: e.nativeEvent.pageX, y: e.nativeEvent.pageY } : undefined);

/** Hauteur du clavier (0 s'il est fermé). */
function useKeyboardHeight() {
  const [h, setH] = useState(0);
  useEffect(() => {
    const show = Keyboard.addListener(Platform.OS === "ios" ? "keyboardWillShow" : "keyboardDidShow", (e) => setH(e.endCoordinates.height));
    const hide = Keyboard.addListener(Platform.OS === "ios" ? "keyboardWillHide" : "keyboardDidHide", () => setH(0));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);
  return h;
}

const MARGE = 16;
const OUVERTURE = { duration: 520, easing: Easing.bezier(0.22, 1, 0.36, 1), useNativeDriver: true } as const;
const FERMETURE = { duration: 240, easing: Easing.in(Easing.cubic), useNativeDriver: true } as const;

export function PopupSheet({
  visible,
  onClose,
  title,
  anchor,
  maxWidth = 340,
  children,
}: {
  visible: boolean;
  onClose: () => void;
  title?: string;
  /** Point touché (voir `anchorOf`). Sans point : fenêtre centrée. */
  anchor?: Anchor;
  /** Largeur maximale (340 par défaut). */
  maxWidth?: number;
  children: ReactNode;
}) {
  const insets = useSafeAreaInsets();
  const { width: W, height: H } = useWindowDimensions();
  const kb = useKeyboardHeight();
  const [mounted, setMounted] = useState(visible);
  const [h, setH] = useState(0);
  const p = useRef(new Animated.Value(0)).current;

  // Ouverture / fermeture animées : le contenu reste monté pendant la fermeture.
  useEffect(() => {
    if (visible) {
      setMounted(true);
      Animated.timing(p, { toValue: 1, ...OUVERTURE }).start();
    } else {
      Keyboard.dismiss();
      Animated.timing(p, { toValue: 0, ...FERMETURE }).start(({ finished }) => {
        if (finished) setMounted(false);
      });
    }
  }, [visible, p]);

  const w = Math.min(maxWidth, W - 2 * MARGE);
  const topLimit = insets.top + MARGE;
  const bottomLimit = (kb > 0 ? H - kb : H - insets.bottom) - MARGE;
  const maxH = bottomLimit - topLimit;
  const px = anchor ? anchor.x : W / 2;
  const py = anchor ? anchor.y : H / 2;
  const left = Math.min(Math.max(px - w / 2, MARGE), W - MARGE - w);
  let top = anchor ? py + 14 : topLimit + (maxH - h) / 2;
  if (anchor && top + h > bottomLimit) top = py - 14 - h; // pas la place dessous : au-dessus
  top = Math.min(Math.max(top, topLimit), Math.max(topLimit, bottomLimit - h));

  if (!mounted) return null;
  const carte = {
    opacity: p.interpolate({ inputRange: [0, 0.45, 1], outputRange: [0, 1, 1] }),
    transform: [{ scale: p.interpolate({ inputRange: [0, 1], outputRange: [0.35, 1] }) }],
  };
  const contenu = {
    opacity: p.interpolate({ inputRange: [0, 0.2, 0.8], outputRange: [0, 0, 1], extrapolate: "clamp" }),
    transform: [{ translateY: p.interpolate({ inputRange: [0, 0.2, 1], outputRange: [14, 14, 0], extrapolate: "clamp" }) }],
  };

  return (
    <Modal transparent animationType="none" statusBarTranslucent visible onRequestClose={onClose}>
      {/* la fenêtre gère le clavier elle-même : ses champs ne doivent pas faire défiler l'écran de derrière */}
      <ContexteClavier.Provider value={rienAFaire}>
      <View style={styles.fill}>
        <Animated.View style={[styles.fill, { opacity: p }]}>
          <BlurView intensity={40} tint="dark" style={styles.fill} />
          <View style={[styles.fill, styles.voile]} />
        </Animated.View>
        <Pressable style={styles.fill} onPress={onClose} accessibilityLabel="Fermer" />
        <Animated.View
          onLayout={(e) => setH(e.nativeEvent.layout.height)}
          style={[
            styles.fenetre,
            {
              left,
              top,
              width: w,
              maxHeight: maxH,
              // la fenêtre grandit à partir du point touché
              transformOrigin: `${Math.min(Math.max(px - left, 0), w)}px ${Math.max(py - top, 0)}px`,
            },
            carte,
          ]}
        >
          <Animated.View style={[{ flexShrink: 1 }, contenu]}>
            {!!title && <Text style={styles.titre}>{title}</Text>}
            <ScrollView bounces={false} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 16 }}>
              {children}
            </ScrollView>
          </Animated.View>
        </Animated.View>
      </View>
      </ContexteClavier.Provider>
    </Modal>
  );
}

/** Ligne d'action : pastille d'icône, libellé, précision, flèche. À placer dans un `PopupSheet`. */
export function SheetRow({ icon, label, hint, danger, onPress }: { icon: IoniconName; label: string; hint?: string; danger?: boolean; onPress: () => void }) {
  const rouge = !!danger;
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} style={({ pressed }) => [styles.ligne, pressed && { opacity: 0.6 }]}>
      <View style={[styles.pastille, { backgroundColor: rouge ? colors.dangerSoft : colors.primarySoft }]}>
        <Ionicons name={icon} size={20} color={rouge ? colors.danger : colors.primary} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={[styles.ligneLabel, rouge && { color: colors.danger }]}>{label}</Text>
        {!!hint && (
          <Text numberOfLines={2} style={styles.ligneHint}>
            {hint}
          </Text>
        )}
      </View>
      <Ionicons name="chevron-forward" size={16} color={colors.inkMuted} />
    </Pressable>
  );
}

/** Ligne de choix d'une liste (filtre, sélecteur) : libellé, détail, coche sur l'option en cours. */
export function SheetOption({ label, detail, selected, onPress }: { label: string; detail?: string; selected?: boolean; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityState={{ selected: !!selected }} style={({ pressed }) => [styles.option, pressed && { backgroundColor: colors.surfaceMuted }]}>
      <View style={{ flex: 1 }}>
        <Text style={[styles.optionLabel, selected && { color: colors.primary }]}>{label}</Text>
        {!!detail && <Text style={styles.ligneHint}>{detail}</Text>}
      </View>
      {selected && <Ionicons name="checkmark" size={20} color={colors.primary} />}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  fill: { position: "absolute", top: 0, left: 0, right: 0, bottom: 0 },
  voile: { backgroundColor: "rgba(15,23,42,0.45)", opacity: 0.55 },
  fenetre: {
    position: "absolute",
    backgroundColor: colors.surface,
    borderRadius: 28,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    paddingTop: 16,
    paddingBottom: 8,
    shadowColor: "#000",
    shadowOpacity: 0.18,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: 10 },
    elevation: 16,
  },
  titre: { fontFamily: fontFamily.bodyBold, fontSize: 18, color: colors.ink, paddingHorizontal: 16, paddingBottom: 8 },
  ligne: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 56, paddingVertical: 8 },
  pastille: { width: 40, height: 40, borderRadius: 14, alignItems: "center", justifyContent: "center" },
  ligneLabel: { fontFamily: fontFamily.bodySemiBold, fontSize: 15, color: colors.ink },
  ligneHint: { fontFamily: fontFamily.body, fontSize: 13, color: colors.inkMuted },
  option: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 52, paddingHorizontal: 10, marginHorizontal: -10, borderRadius: 14 },
  optionLabel: { fontFamily: fontFamily.bodySemiBold, fontSize: 15.5, color: colors.ink },
});
