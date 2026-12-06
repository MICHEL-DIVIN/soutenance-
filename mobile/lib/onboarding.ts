import { useCallback, useEffect, useState } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";

// Même pattern singleton + AsyncStorage que lib/session.ts - l'écran de
// présentation ne doit s'afficher qu'une fois, pas à chaque lancement.
const STORAGE_KEY = "eduka-etudiant:onboarding-seen";

/**
 * TEMPORAIRE - mise au point du design : tant que ce drapeau vaut `true`, la présentation se rejoue à CHAQUE lancement
 * ou rechargement, même déjà vue. Terminer la présentation fonctionne normalement pendant la session.
 * Une fois le design validé, passer à `false` : la présentation ne s'affiche alors qu'au premier lancement.
 */
const REJOUER_A_CHAQUE_LANCEMENT = true;

type State = { seen: boolean; hydrated: boolean };

let current: State = { seen: false, hydrated: false };
let listeners: Array<(state: State) => void> = [];

function emit() {
  listeners.forEach((listener) => listener(current));
}

AsyncStorage.getItem(STORAGE_KEY)
  .then((raw) => {
    current = { seen: !REJOUER_A_CHAQUE_LANCEMENT && raw === "1", hydrated: true };
    emit();
  })
  .catch(() => {
    current = { seen: false, hydrated: true };
    emit();
  });

export function useOnboarding() {
  const [state, setState] = useState(current);

  useEffect(() => {
    listeners.push(setState);
    // La lecture d'AsyncStorage a pu se terminer entre le premier rendu et cet abonnement : sans cette ligne,
    // l'écran resterait sur l'état initial (`hydrated: false`) pour toujours - écran blanc au démarrage de l'APK,
    // où cette lecture est assez rapide pour tomber dans cet intervalle (même correctif que lib/session.ts).
    setState(current);
    return () => {
      listeners = listeners.filter((listener) => listener !== setState);
    };
  }, []);

  const markSeen = useCallback(() => {
    current = { ...current, seen: true };
    emit();
    AsyncStorage.setItem(STORAGE_KEY, "1").catch(() => {});
  }, []);

  return { seen: state.seen, hydrated: state.hydrated, markSeen };
}
