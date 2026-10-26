import { ImageManipulator, SaveFormat } from "expo-image-manipulator";

/** Plus grand côté d'une photo envoyée : un document reste parfaitement lisible, pour quelques centaines de Ko. */
const COTE_MAX = 2000;
const QUALITE_JPEG = 0.7;

export type PhotoPrete = { uri: string; nom: string; type: "image/jpeg" };

/**
 * Prépare une photo avant l'envoi : réduite (plus grand côté ≤ 2000 px) et réenregistrée en JPEG compressé.
 *
 * Sans ça, une photo d'appareil récent dépasse souvent 5 Mo : le serveur la refuse en plein envoi et, sur Android,
 * l'application ne voit qu'une coupure (« Connexion impossible »). Le JPEG règle aussi les formats que le serveur
 * n'accepte pas (HEIC des iPhone et de certains Android) et les images annoncées sous un autre type que le leur.
 */
export async function preparerPhoto(source: { uri: string; width: number; height: number }, nom: string): Promise<PhotoPrete> {
  const contexte = ImageManipulator.manipulate(source.uri);
  if (Math.max(source.width, source.height) > COTE_MAX) {
    contexte.resize(source.width >= source.height ? { width: COTE_MAX } : { height: COTE_MAX });
  }
  const image = await contexte.renderAsync();
  const resultat = await image.saveAsync({ compress: QUALITE_JPEG, format: SaveFormat.JPEG });
  return { uri: resultat.uri, nom: `${nom.replace(/\.[^.]+$/, "")}.jpg`, type: "image/jpeg" };
}
