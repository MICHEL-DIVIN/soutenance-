// Palette eduKa / CIRAS, partagee avec la version web : vert de marque,
// neutres ardoise et couleurs reservees aux statuts fonctionnels.
export const colors = {
  ink: "#1E2A3B",
  inkSecondary: "#526173",
  inkMuted: "#94A1B5",
  paper: "#FFFFFF",
  surface: "#FFFFFF",
  surfaceMuted: "#F1F5F9",
  border: "#E4E7EE",
  borderLight: "#EEF0F5",
  line: "#EEF0F5",

  primary: "#1DA75F",
  primaryDark: "#16864C",
  primaryLight: "#3ED07F",
  primarySoft: "#E3F7EC",
  primarySoftStrong: "#C9F0D9",

  success: "#1DA75F",
  successInk: "#16864C",
  successSoft: "#E3F7EC",
  danger: "#F0512A",
  dangerInk: "#C83F20",
  dangerSoft: "#FEE9E1",
  warning: "#EF8F3C",
  warningInk: "#92551F",
  warningSoft: "#FFF2E4",
  violet: "#8B5CF6",
  violetSoft: "#EDE9FE",

  white: "#FFFFFF",
} as const;

/** Teintes des tuiles matière : cercle pastel + icône soutenue. */
export const tints = {
  blue: { bg: "#DBEAFE", fg: "#2563EB" },
  purple: { bg: "#F3E8FF", fg: "#9333EA" },
  green: { bg: "#DCFCE7", fg: "#16A34A" },
  pink: { bg: "#FCE7F3", fg: "#DB2777" },
  orange: { bg: "#FFEDD5", fg: "#EA580C" },
  teal: { bg: "#CCFBF1", fg: "#0D9488" },
  indigo: { bg: "#E0E7FF", fg: "#4F46E5" },
} as const;

export type TintKey = keyof typeof tints;
