import { useCallback, useState } from "react";

/**
 * État du « tirer pour rafraîchir » : le spinner ne doit refléter QUE le geste de l'utilisateur.
 *
 * Avant, les écrans lui donnaient `chargement && donnees !== null`, vrai aussi pendant les revalidations silencieuses
 * (retour sur l'écran, sondage périodique) : le spinner apparaissait tout seul à l'ouverture de chaque page et,
 * sur iOS, repoussait le contenu vers le bas - la page « bougeait » à chaque navigation. Désormais le spinner ne
 * s'affiche que de la traction jusqu'à la fin de la requête qu'elle a lancée.
 */
export function useRafraichissementManuel(action?: () => unknown) {
  const [enCours, setEnCours] = useState(false);
  const onRefresh = useCallback(async () => {
    setEnCours(true);
    try {
      await action?.();
    } finally {
      setEnCours(false);
    }
  }, [action]);
  return { refreshing: enCours, onRefresh };
}
