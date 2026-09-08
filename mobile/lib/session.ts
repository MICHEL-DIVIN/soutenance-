import { useCallback, useEffect, useState } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { students, Student } from "@/data/students";

// Pas de vraie sécurité ici : eduKa n'a aucun backend, ce PIN mock existe
// uniquement pour offrir un vrai geste "se connecter" cohérent avec le reste
// de l'app (mock partout). Le pattern (état module + liste d'abonnés +
// hydratation asynchrone au démarrage) reprend l'esprit de useSharedX() côté
// web (cf. lib/shared-*.ts), adapté : pas d'événement "storage" ici, un
// mobile n'a qu'un seul processus/écran actif à la fois, une simple liste
// d'abonnés en mémoire suffit à garder tous les composants synchronisés.
const SESSION_KEY = "eduka-etudiant:session";

type SessionState = { matricule: string | null; hydrated: boolean };

let current: SessionState = { matricule: null, hydrated: false };
let listeners: Array<(state: SessionState) => void> = [];

function emit() {
  listeners.forEach((listener) => listener(current));
}

AsyncStorage.getItem(SESSION_KEY)
  .then((stored) => {
    current = { matricule: stored, hydrated: true };
    emit();
  })
  .catch(() => {
    current = { matricule: null, hydrated: true };
    emit();
  });

function setMatricule(matricule: string | null) {
  current = { ...current, matricule };
  emit();
  if (matricule) {
    AsyncStorage.setItem(SESSION_KEY, matricule).catch(() => {});
  } else {
    AsyncStorage.removeItem(SESSION_KEY).catch(() => {});
  }
}

export function useSession() {
  const [state, setState] = useState(current);

  useEffect(() => {
    listeners.push(setState);
    return () => {
      listeners = listeners.filter((listener) => listener !== setState);
    };
  }, []);

  const login = useCallback((matricule: string, pin: string): Student | null => {
    const match = students.find(
      (s) => s.matricule.toLowerCase() === matricule.trim().toLowerCase() && s.pin === pin.trim()
    );
    if (!match) return null;
    setMatricule(match.matricule);
    return match;
  }, []);

  const logout = useCallback(() => setMatricule(null), []);

  const student: Student | null = state.matricule
    ? students.find((s) => s.matricule === state.matricule) ?? null
    : null;

  return { student, hydrated: state.hydrated, login, logout };
}
