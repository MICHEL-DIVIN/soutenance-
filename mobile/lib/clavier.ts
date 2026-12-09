import { createContext, useContext, useEffect, useState } from "react";
import { Keyboard, Platform, TextInput } from "react-native";

/**
 * Clavier virtuel. Android 15+ impose l'affichage bord à bord : la fenêtre n'est plus redimensionnée quand le
 * clavier s'ouvre, il recouvre simplement le bas de l'écran. C'est donc à l'écran de réserver la place du clavier
 * et de remonter le champ actif au-dessus (voir `Ecran` dans `components/Ui.tsx`).
 */

/** Haut du clavier, en coordonnées de fenêtre (`null` s'il est fermé). */
export function useHautClavier(): number | null {
  const [haut, setHaut] = useState<number | null>(null);
  useEffect(() => {
    const ouverture = Keyboard.addListener(Platform.OS === "ios" ? "keyboardWillShow" : "keyboardDidShow", (e) =>
      setHaut(e.endCoordinates.height > 0 ? e.endCoordinates.screenY : null),
    );
    const fermeture = Keyboard.addListener(Platform.OS === "ios" ? "keyboardWillHide" : "keyboardDidHide", () => setHaut(null));
    return () => {
      ouverture.remove();
      fermeture.remove();
    };
  }, []);
  return haut;
}

/** Champ qui a le focus, s'il y en a un. */
export function champActif() {
  return TextInput.State.currentlyFocusedInput?.() ?? null;
}

/** Fourni par `Ecran` : remonte le champ actif au-dessus du clavier. Hors d'un `Ecran`, ne fait rien. */
export const ContexteClavier = createContext<() => void>(() => {});

export function useRendreChampVisible() {
  return useContext(ContexteClavier);
}
