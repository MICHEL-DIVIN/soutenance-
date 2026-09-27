import { Platform, ViewStyle } from "react-native";
import { colors } from "./colors";

// Echelle de rayons et de relief partagee par les ecrans mobiles.
export const radius = {
  sm: 8,
  md: 12,
  lg: 14,
  xl: 18,
  pill: 28,
  full: 999,
} as const;

export const SCREEN_PADDING = 20;

export const shadowSoft: ViewStyle = {
  shadowColor: "#1E2A3B",
  shadowOffset: { width: 0, height: 2 },
  shadowOpacity: 0.03,
  shadowRadius: 5,
  ...Platform.select({ android: { elevation: 1 }, default: {} }),
};

export const shadowCard: ViewStyle = {
  shadowColor: "#1E2A3B",
  shadowOffset: { width: 0, height: 2 },
  shadowOpacity: 0.04,
  shadowRadius: 6,
  ...Platform.select({ android: { elevation: 1 }, default: {} }),
};

/** Relief discret : le contour structure les cartes, l'ombre reste secondaire. */
export const cardRaised: ViewStyle = {
  borderWidth: 1,
  borderColor: colors.border,
  shadowColor: "#1E2A3B",
  shadowOffset: { width: 0, height: 2 },
  shadowOpacity: 0.035,
  shadowRadius: 6,
  ...Platform.select({ android: { elevation: 1 }, default: {} }),
};

/** Etat presse d'une carte interactive. */
export const cardPressed: ViewStyle = {
  borderColor: colors.primary,
  transform: [{ scale: 0.985 }],
};

export const shadowFloat: ViewStyle = {
  shadowColor: "#1E2A3B",
  shadowOffset: { width: 0, height: 2 },
  shadowOpacity: 0.08,
  shadowRadius: 6,
  ...Platform.select({ android: { elevation: 2 }, default: {} }),
};

export const shadowTopBar: ViewStyle = {
  shadowColor: "#1E2A3B",
  shadowOffset: { width: 0, height: -2 },
  shadowOpacity: 0.04,
  shadowRadius: 6,
  ...Platform.select({ android: { elevation: 1 }, default: {} }),
};
