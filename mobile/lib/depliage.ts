import { LayoutAnimation } from "react-native";

/**
 * Animation commune des éléments dépliables : à appeler juste AVANT le changement d'état qui ouvre ou ferme l'élément.
 * La hauteur se déploie en douceur (220 ms), le contenu qui apparaît ou disparaît s'estompe, et tout ce qui se trouve
 * en dessous glisse avec lui. Une seule courbe pour toute l'application, volontairement simple.
 */
export function animerDepliage(): void {
  LayoutAnimation.configureNext(LayoutAnimation.create(220, "easeInEaseOut", "opacity"));
}
