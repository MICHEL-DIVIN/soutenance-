import * as Location from "expo-location";

export type Position = { latitude: number; longitude: number; precision: number | null };

/** La localisation n'a pas pu être obtenue : le message est destiné à l'étudiant. */
export class PositionIndisponible extends Error {}

// Le serveur ne réclame la position que si le périmètre du campus est configuré (CU17, étape 3). On ne la demande donc
// qu'après son premier « POSITION_REQUISE », puis dès le scan suivant, pour ne pas déranger avant d'en avoir besoin.
let requise = false;
export const positionDejaRequise = () => requise;
export const marquerPositionRequise = () => {
  requise = true;
};

const DELAI_FIX_OPPORTUNISTE_MS = 8_000;
let dernierePosition: Position | null = null;

/** Position actuelle, autorisation demandée au besoin (au premier usage seulement, jamais en tâche de fond). */
export async function obtenirPosition(): Promise<Position> {
  const permission = await Location.requestForegroundPermissionsAsync();
  if (!permission.granted) {
    throw new PositionIndisponible("La localisation est refusée : autorisez-la dans les réglages du téléphone, elle sert à vérifier que vous êtes dans l'établissement.");
  }
  try {
    const p = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
    dernierePosition = { latitude: p.coords.latitude, longitude: p.coords.longitude, precision: p.coords.accuracy };
    return dernierePosition;
  } catch {
    throw new PositionIndisponible("Position introuvable. Vérifiez que la localisation du téléphone est activée, puis rescannez.");
  }
}

/**
 * Capture la position en tâche de fond dès l'ouverture de l'écran de scan (CU17 hors ligne) : hors ligne, il
 * n'y a plus de round-trip serveur pour déclencher la demande paresseuse ci-dessus, donc la position doit être
 * pré-capturée par anticipation pour pouvoir accompagner un scan mis en file. Ne demande JAMAIS la permission
 * elle-même (seulement si déjà accordée) — l'app ne doit jamais solliciter la localisation avant d'en avoir
 * eu besoin au moins une fois via le flux normal ci-dessus. N'échoue jamais : renvoie `null` au pire.
 */
export async function obtenirPositionOpportuniste(): Promise<Position | null> {
  try {
    const permission = await Location.getForegroundPermissionsAsync();
    if (!permission.granted) return null;

    const fix = await Promise.race([
      Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High }).then((p): Position => ({ latitude: p.coords.latitude, longitude: p.coords.longitude, precision: p.coords.accuracy })),
      new Promise<null>((resolve) => setTimeout(() => resolve(null), DELAI_FIX_OPPORTUNISTE_MS)),
    ]);
    if (fix) {
      dernierePosition = fix;
      return fix;
    }

    // Fix GPS trop lent (hors couverture réseau assistée, à l'intérieur) : on retombe sur la dernière position
    // connue du système plutôt que de laisser un scan hors ligne sans aucune position.
    const derniereConnue = await Location.getLastKnownPositionAsync();
    if (derniereConnue) {
      dernierePosition = { latitude: derniereConnue.coords.latitude, longitude: derniereConnue.coords.longitude, precision: derniereConnue.coords.accuracy };
    }
    return dernierePosition;
  } catch {
    return dernierePosition;
  }
}

/** Dernière position connue (capturée par `obtenirPosition`/`obtenirPositionOpportuniste`) — utilisée en
 * dernier recours pour accompagner un scan mis en file hors ligne si aucune capture fraîche n'a réussi. */
export function positionPreCapturee(): Position | null {
  return dernierePosition;
}
