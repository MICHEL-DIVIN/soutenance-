import { useEffect, useState } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { students, Student } from "@/data/students";

// Plus d'écran de connexion : l'app s'ouvre directement sur un compte
// étudiant. Si un matricule a été mémorisé par une ancienne version (quand
// la connexion existait), on le garde ; sinon on utilise l'étudiant de
// démonstration. Même pattern état module + abonnés + hydratation
// asynchrone que les autres stores (useSharedX() côté web).
const SESSION_KEY = "eduka-etudiant:session";
export const DEFAULT_MATRICULE = "L3-2023-089"; // Sarah Martin

type SessionState = { matricule: string; hydrated: boolean };

let current: SessionState = { matricule: DEFAULT_MATRICULE, hydrated: false };
let listeners: Array<(state: SessionState) => void> = [];

function emit() {
  listeners.forEach((listener) => listener(current));
}

AsyncStorage.getItem(SESSION_KEY)
  .then((stored) => {
    const known = stored && students.some((s) => s.matricule === stored);
    current = { matricule: known ? stored! : DEFAULT_MATRICULE, hydrated: true };
    emit();
  })
  .catch(() => {
    current = { ...current, hydrated: true };
    emit();
  });

export function useSession() {
  const [state, setState] = useState(current);

  useEffect(() => {
    listeners.push(setState);
    setState(current);
    return () => {
      listeners = listeners.filter((listener) => listener !== setState);
    };
  }, []);

  const student: Student = students.find((s) => s.matricule === state.matricule) ?? students[0];

  return { student, hydrated: state.hydrated };
}
