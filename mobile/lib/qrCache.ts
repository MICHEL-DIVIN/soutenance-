import AsyncStorage from "@react-native-async-storage/async-storage";

/**
 * Cache local du secret de séance (CU18 hors ligne) - reçu au démarrage ou à chaque lecture réussie du QR
 * (`GET seances/:id/qr`), il permet à l'app enseignant de continuer à générer le QR localement si le réseau
 * tombe ensuite (voir `lib/qrHorsLigne.ts`). Jamais réutilisé pour une autre séance, purgé à sa clôture.
 */

const cle = (seanceId: string) => `ciras:secret-seance:${seanceId}`;

export async function memoriserSecretSeance(seanceId: string, secretSeance: string): Promise<void> {
  try {
    await AsyncStorage.setItem(cle(seanceId), secretSeance);
  } catch {
    // Pas grave : le secret sera re-mémorisé à la prochaine lecture réussie du QR en ligne.
  }
}

export async function lireSecretSeance(seanceId: string): Promise<string | null> {
  try {
    return await AsyncStorage.getItem(cle(seanceId));
  } catch {
    return null;
  }
}

export async function oublierSecretSeance(seanceId: string): Promise<void> {
  try {
    await AsyncStorage.removeItem(cle(seanceId));
  } catch {
    // Un secret périmé qui reste en cache n'est pas un problème de sécurité (il expire de toute façon avec
    // la fenêtre de la séance côté serveur), seulement un oubli de nettoyage sans conséquence.
  }
}
