import * as Location from "expo-location";

export type Position = { latitude: number; longitude: number; precision: number | null };

/** La localisation n'a pas pu être obtenue : le message est destiné à l'étudiant. */
export class PositionIndisponible extends Error {}

// Le serveur ne réclame la position que si le périmètre du campus est configuré (CU10, étape 3). Tant que l'étudiant
// n'a pas autorisé la localisation, on ne la demande qu'après le premier « POSITION_REQUISE », pour ne pas déranger
// avant d'en avoir besoin ; une fois autorisée, elle accompagne le scan dès le premier envoi (voir le scanner).
let requise = false;
export const positionDejaRequise = () => requise;
export const marquerPositionRequise = () => {
  requise = true;
};

const DELAI_FIX_OPPORTUNISTE_MS = 8_000;
// Une position de moins d'une minute, précise à 150 m, est réutilisée pour éviter d'attendre un nouveau fix : le
// serveur ne déduit de toute façon la précision déclarée qu'à hauteur de la tolérance réglée (10 m par défaut, RG16).
const FRAICHEUR_MS = 60_000;
const PRECISION_SUFFISANTE_M = 150;
let dernierePosition: Position | null = null;
let dernierePositionLe = 0;

function retenir(p: Location.LocationObject): Position {
  dernierePosition = { latitude: p.coords.latitude, longitude: p.coords.longitude, precision: p.coords.accuracy };
  dernierePositionLe = p.timestamp || Date.now();
  return dernierePosition;
}

const recente = () =>
  dernierePosition !== null &&
  Date.now() - dernierePositionLe < FRAICHEUR_MS &&
  (dernierePosition.precision ?? Infinity) <= PRECISION_SUFFISANTE_M;

async function demanderAutorisation(): Promise<void> {
  const permission = await Location.requestForegroundPermissionsAsync();
  if (!permission.granted) {
    throw new PositionIndisponible("La localisation est refusée : autorisez-la dans les réglages du téléphone, elle sert à vérifier que vous êtes dans l'établissement.");
  }
}

/** Vrai si l'étudiant a déjà autorisé la localisation : le scan peut alors l'envoyer d'emblée, sans attendre que
 * le serveur la réclame (un aller-retour de moins). Ne déclenche jamais de demande d'autorisation. */
export async function localisationAutorisee(): Promise<boolean> {
  try {
    return (await Location.getForegroundPermissionsAsync()).granted;
  } catch {
    return false;
  }
}

/**
 * Position pour un scan en ligne, au plus vite : (1) celle capturée à l'ouverture du scanner si elle est récente ;
 * (2) sinon la dernière position connue du téléphone, si elle est récente et assez précise ; (3) sinon une mesure
 * fraîche en précision « équilibrée » (Wi-Fi et réseau mobile), bien plus rapide en salle que le GPS haute précision.
 * Autorisation demandée au besoin (au premier usage seulement, jamais en tâche de fond).
 */
export async function obtenirPosition(): Promise<Position> {
  if (recente()) return dernierePosition!;
  await demanderAutorisation();
  try {
    const connue = await Location.getLastKnownPositionAsync({ maxAge: FRAICHEUR_MS, requiredAccuracy: PRECISION_SUFFISANTE_M });
    if (connue) return retenir(connue);
    return retenir(await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }));
  } catch {
    throw new PositionIndisponible("Position introuvable. Vérifiez que la localisation du téléphone est activée, puis rescannez.");
  }
}

/**
 * Capture la position en tâche de fond dès l'ouverture de l'écran de scan : le scan en ligne la réutilise si elle
 * est encore récente (aucune attente au moment du scan), et un scan hors ligne en a besoin car il n'y a plus de
 * serveur pour la réclamer. Ne demande JAMAIS la permission elle-même (seulement si déjà accordée) - l'app ne doit
 * jamais solliciter la localisation avant d'en avoir eu besoin au moins une fois. N'échoue jamais : `null` au pire.
 */
export async function obtenirPositionOpportuniste(): Promise<Position | null> {
  try {
    if (!(await localisationAutorisee())) return null;

    const fix = await Promise.race([
      Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }).then(retenir),
      new Promise<null>((resolve) => setTimeout(() => resolve(null), DELAI_FIX_OPPORTUNISTE_MS)),
    ]);
    if (fix) return fix;

    // Fix trop lent (à l'intérieur, sans réseau) : on retombe sur la dernière position connue du système plutôt que
    // de laisser un scan hors ligne sans aucune position. Son horodatage réel est conservé : si elle est ancienne,
    // le scan en ligne ne la réutilisera pas (voir `recente`).
    const derniereConnue = await Location.getLastKnownPositionAsync();
    if (derniereConnue) retenir(derniereConnue);
    return dernierePosition;
  } catch {
    return dernierePosition;
  }
}

/** Dernière position connue (capturée par `obtenirPosition`/`obtenirPositionOpportuniste`) - utilisée en
 * dernier recours pour accompagner un scan mis en file hors ligne si aucune capture fraîche n'a réussi. */
export function positionPreCapturee(): Position | null {
  return dernierePosition;
}
