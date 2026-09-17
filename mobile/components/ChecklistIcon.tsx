import Svg, { Path } from "react-native-svg";

// Icône de l'onglet Présences de la maquette : trois coches alignées face à
// trois traits. Aucune bibliothèque d'icônes n'a exactement ce dessin
// (Ionicons n'en a pas, MaterialCommunityIcons mélange carré et coche).
export function ChecklistIcon({ size = 26, color = "#0F172A" }: { size?: number; color?: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M3 5.5l1.6 1.6L7.8 4M3 12l1.6 1.6L7.8 10.5M3 18.5l1.6 1.6L7.8 17"
        stroke={color}
        strokeWidth={1.9}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <Path d="M11 5.8h10M11 12.3h10M11 18.8h10" stroke={color} strokeWidth={2} strokeLinecap="round" />
    </Svg>
  );
}
