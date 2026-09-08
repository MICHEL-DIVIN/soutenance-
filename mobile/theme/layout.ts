import { Platform, ViewStyle } from "react-native";
import { colors } from "./colors";

// Rayons et ombres repris tels quels de GestionBiblio/apps/mobile
// (constants/Layout.ts) — même vocabulaire de radius, même recette d'ombre
// "flottante" colorée sur les boutons pleins (juste teintée de notre accent
// plutôt que du bleu de leur app).
export const radius = {
  sm: 10,
  md: 14,
  lg: 18,
  xl: 22,
  pill: 28,
  full: 999,
} as const;

export const shadowSoft: ViewStyle = {
  shadowColor: "#0F172A",
  shadowOffset: { width: 0, height: 2 },
  shadowOpacity: 0.06,
  shadowRadius: 8,
  ...Platform.select({ android: { elevation: 2 }, default: {} }),
};

export const shadowCard: ViewStyle = {
  shadowColor: "#0F172A",
  shadowOffset: { width: 0, height: 6 },
  shadowOpacity: 0.08,
  shadowRadius: 16,
  ...Platform.select({ android: { elevation: 5 }, default: {} }),
};

export const shadowFloat: ViewStyle = {
  shadowColor: colors.accent,
  shadowOffset: { width: 0, height: 8 },
  shadowOpacity: 0.18,
  shadowRadius: 20,
  ...Platform.select({ android: { elevation: 8 }, default: {} }),
};

export const shadowTopBar: ViewStyle = {
  shadowColor: "#0F172A",
  shadowOffset: { width: 0, height: -4 },
  shadowOpacity: 0.08,
  shadowRadius: 12,
  ...Platform.select({ android: { elevation: 12 }, default: {} }),
};
