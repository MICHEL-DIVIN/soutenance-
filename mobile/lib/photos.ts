import { Platform } from "react-native";
import { File as FichierExpo } from "expo-file-system";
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

/**
 * Joint une photo préparée à un formulaire d'envoi.
 *
 * Expo remplace `fetch` par sa propre implémentation (`expo/fetch`), qui REFUSE l'ancienne forme React Native
 * `{ uri, name, type }` (« Unsupported FormDataPart implementation ») : l'appel échouait dans le téléphone, avant
 * même de partir, et l'application affichait « Connexion impossible » quelle que soit la photo. Elle accepte en
 * revanche un fichier `expo-file-system`, dont le nom et le type (`image/jpeg`) viennent de l'extension `.jpg`.
 * Sur le web, le `fetch` du navigateur attend un vrai fichier : on relit la photo en `Blob`.
 */
export async function joindrePhoto(formulaire: FormData, champ: string, photo: PhotoPrete): Promise<void> {
  if (Platform.OS === "web") {
    const blob = await (await fetch(photo.uri)).blob();
    formulaire.append(champ, new Blob([blob], { type: photo.type }), photo.nom);
    return;
  }
  formulaire.append(champ, new FichierExpo(photo.uri) as unknown as Blob, photo.nom);
}
