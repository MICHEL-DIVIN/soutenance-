import type { ReactNode } from "react";
import { StyleSheet, Text } from "react-native";
import { PopupSheet, type Anchor } from "@/components/PopupSheet";
import { colors } from "@/theme/colors";
import { fontFamily } from "@/theme/typography";

/**
 * Petite fenêtre flottante (voir `PopupSheet`) pour les contenus statiques et les petits choix (photo, export).
 * `anchor` : point touché, d'où la fenêtre sort ; absent, elle est centrée.
 */
export function InfoModal({
  visible,
  title,
  onClose,
  anchor,
  children,
}: {
  visible: boolean;
  title: string;
  onClose: () => void;
  anchor?: Anchor;
  children: ReactNode;
}) {
  return (
    <PopupSheet visible={visible} title={title} onClose={onClose} anchor={anchor}>
      {typeof children === "string" ? <Text style={styles.text}>{children}</Text> : children}
    </PopupSheet>
  );
}

const styles = StyleSheet.create({
  text: { fontFamily: fontFamily.body, fontSize: 14.5, color: colors.inkSecondary, lineHeight: 22, paddingBottom: 8 },
});
