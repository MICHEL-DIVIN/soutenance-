// Palette de la refonte (maquette "Bonjour, Sophie") : bleu vif en identité,
// repris de la vraie palette de BILINKS-MOBILE (constants/Colors.ts :
// primary #2563EB, secondary #EFF6FF, neutres slate), sur un fond gris-bleu
// très clair. Les statuts de présence ont chacun un couple texte/fond
// pastel, comme les pilules "Présent / Absent / En attente de sync".
export const colors = {
  ink: "#0F172A",
  inkSecondary: "#475569",
  inkMuted: "#94A3B8",
  paper: "#F4F6FB",
  surface: "#FFFFFF",
  surfaceMuted: "#F1F5F9",
  border: "#E2E8F0",
  borderLight: "#EEF2F7",
  line: "#F1F5F9",

  primary: "#2563EB",
  primaryDark: "#1D4ED8",
  primaryLight: "#60A5FA",
  primarySoft: "#EFF6FF",
  primarySoftStrong: "#DBEAFE",

  success: "#10B981",
  successInk: "#047857",
  successSoft: "#D1FAE5",
  danger: "#EF4444",
  dangerInk: "#B91C1C",
  dangerSoft: "#FEE2E2",
  warning: "#F59E0B",
  warningInk: "#92400E",
  warningSoft: "#FEF3C7",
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
