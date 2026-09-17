import { useCallback, useEffect, useState } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";

// Une photo de profil par matricule, purement locale à l'appareil. Depuis la
// refonte, deux écrans l'affichent (en-tête d'Accueil + Profil) : même
// pattern singleton + abonnés que session.ts pour qu'un changement de photo
// sur Profil se voie immédiatement sur l'Accueil.
function keyFor(matricule: string) {
  return `eduka-etudiant:avatar:${matricule}`;
}

const cache: Record<string, string | null> = {};
let listeners: Array<() => void> = [];

function emit() {
  listeners.forEach((l) => l());
}

export function useAvatar(matricule: string | null) {
  const [, force] = useState(0);

  useEffect(() => {
    const listener = () => force((n) => n + 1);
    listeners.push(listener);
    return () => {
      listeners = listeners.filter((l) => l !== listener);
    };
  }, []);

  useEffect(() => {
    if (!matricule || matricule in cache) return;
    AsyncStorage.getItem(keyFor(matricule))
      .then((uri) => {
        cache[matricule] = uri;
        emit();
      })
      .catch(() => {
        cache[matricule] = null;
        emit();
      });
  }, [matricule]);

  const save = useCallback(
    (next: string) => {
      if (!matricule) return;
      cache[matricule] = next;
      emit();
      AsyncStorage.setItem(keyFor(matricule), next).catch(() => {});
    },
    [matricule]
  );

  return { uri: matricule ? cache[matricule] ?? null : null, save };
}
