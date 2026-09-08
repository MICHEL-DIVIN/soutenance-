import { useCallback, useEffect, useState } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";

// Une photo de profil par matricule, purement locale à l'appareil — pas de
// backend pour l'héberger. Contrairement à session.ts/justifications.ts,
// un seul écran (Profil) la consomme : pas besoin du pattern singleton +
// liste d'abonnés, un simple état local suffit.
function keyFor(matricule: string) {
  return `eduka-etudiant:avatar:${matricule}`;
}

export function useAvatar(matricule: string | null) {
  const [uri, setUri] = useState<string | null>(null);

  useEffect(() => {
    if (!matricule) {
      setUri(null);
      return;
    }
    AsyncStorage.getItem(keyFor(matricule))
      .then(setUri)
      .catch(() => setUri(null));
  }, [matricule]);

  const save = useCallback(
    (next: string) => {
      if (!matricule) return;
      setUri(next);
      AsyncStorage.setItem(keyFor(matricule), next).catch(() => {});
    },
    [matricule]
  );

  return { uri, save };
}
