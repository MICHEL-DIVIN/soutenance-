// Uniquement Inter, comme GestionBiblio/apps/mobile (aucune police serif
// mélangée là-bas) — le pairing Fraunces/Inter du premier essai a été
// explicitement rejeté ("la police je n'aime pas"), donc les gros titres
// utilisent maintenant Inter Bold/ExtraBold plutôt qu'une display face à part.
export const fontFamily = {
  displayMedium: "Inter_600SemiBold",
  displaySemiBold: "Inter_700Bold",
  displayExtraBold: "Inter_800ExtraBold",
  body: "Inter_400Regular",
  bodyMedium: "Inter_500Medium",
  bodySemiBold: "Inter_600SemiBold",
  bodyBold: "Inter_700Bold",
} as const;

export const fontSize = {
  xs: 12,
  sm: 13,
  base: 15,
  lg: 17,
  xl: 20,
  hero: 30,
} as const;
