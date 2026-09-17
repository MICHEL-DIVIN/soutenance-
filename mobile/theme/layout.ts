import { Platform, ViewStyle } from "react-native";
import { colors } from "./colors";

// Rayons et ombres repris de BILINKS-MOBILE (constants/Layout.ts) — cartes
// très arrondies et ombres douces, bouton plein avec lueur bleue.
export const radius = {
  sm: 10,
  md: 14,
  lg: 18,
  xl: 24,
  pill: 28,
  full: 999,
} as const;

export const SCREEN_PADDING = 20;

export const shadowSoft: ViewStyle = {
  shadowColor: "#0F172A",
  shadowOffset: { width: 0, height: 2 },
  shadowOpacity: 0.05,
  shadowRadius: 8,
  ...Platform.select({ android: { elevation: 2 }, default: {} }),
};

export const shadowCard: ViewStyle = {
  shadowColor: "#0F172A",
  shadowOffset: { width: 0, height: 6 },
  shadowOpacity: 0.07,
  shadowRadius: 16,
  ...Platform.select({ android: { elevation: 4 }, default: {} }),
};

/** Relief des cartes, recette BILINKS : fin contour clair + ombre diffuse
 * teintée de bleu qui fait flotter la carte (pas de tranche dure). */
export const cardRaised: ViewStyle = {
  borderWidth: 1,
  borderColor: "#EEF2F7",
  shadowColor: "#1D3BD1",
  shadowOffset: { width: 0, height: 6 },
  shadowOpacity: 0.09,
  shadowRadius: 14,
  ...Platform.select({ android: { elevation: 4 }, default: {} }),
};

/** Appui sur une carte cliquable : contour bleu et léger rétrécissement. */
export const cardPressed: ViewStyle = {
  borderColor: colors.primary,
  transform: [{ scale: 0.985 }],
};

export const shadowFloat: ViewStyle = {
  shadowColor: colors.primary,
  shadowOffset: { width: 0, height: 8 },
  shadowOpacity: 0.28,
  shadowRadius: 18,
  ...Platform.select({ android: { elevation: 8 }, default: {} }),
};

export const shadowTopBar: ViewStyle = {
  shadowColor: "#0F172A",
  shadowOffset: { width: 0, height: -4 },
  shadowOpacity: 0.08,
  shadowRadius: 12,
  ...Platform.select({ android: { elevation: 12 }, default: {} }),
};
