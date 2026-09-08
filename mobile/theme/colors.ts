// Neutres repris du web eduKa (app/globals.css) pour la continuité entre les
// deux apps. L'accent vert, lui, est repris directement de GestionBiblio
// (D:/archive/GestionBiblio/apps/mobile) — c'est le vert qui se voit
// réellement à l'écran là-bas (constants/Colors.ts: colors.success/colors.free,
// utilisé sur les coches de validation, les badges "disponible"), pas le vert
// forêt sombre (BRAND_PALETTE.green) qui n'apparaît qu'en dégradé de fond et
// jamais en aplat — un premier essai ici l'avait pris à tort comme référence,
// d'où le rendu trop sombre signalé.
export const colors = {
  ink: "#1E2A3B",
  inkMuted: "#94A1B5",
  paper: "#F3F4F6",
  surface: "#FFFFFF",
  surfaceMuted: "#F1F5F9",
  border: "#E4E7EE",
  borderLight: "#E5E7EB",
  line: "#EEF0F5",

  accent: "#10B981",
  accentSoft: "#D1FAE5",

  success: "#0D9488",
  successSoft: "#E1F4F2",
  danger: "#DC3545",
  dangerSoft: "#FBE3E6",
  warning: "#F0A202",
  warningSoft: "#FDF0DA",

  white: "#FFFFFF",
} as const;

export type AppColors = typeof colors;
