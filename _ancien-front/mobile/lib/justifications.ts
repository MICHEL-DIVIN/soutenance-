import { useCallback, useEffect, useMemo, useState } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { Justification, justificationsSeed } from "@/data/justifications";

const STORAGE_KEY = "eduka-etudiant:justifications";

let current: Justification[] = justificationsSeed;
let hydrated = false;
let listeners: Array<(list: Justification[]) => void> = [];

function emit() {
  listeners.forEach((listener) => listener(current));
}

AsyncStorage.getItem(STORAGE_KEY)
  .then((raw) => {
    if (raw) {
      try {
        current = JSON.parse(raw);
      } catch {
        // JSON corrompu : on garde le seed plutôt que de planter l'app.
      }
    }
    hydrated = true;
    emit();
  })
  .catch(() => {
    hydrated = true;
    emit();
  });

function persist(next: Justification[]) {
  current = next;
  emit();
  AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(next)).catch(() => {});
}

export function useJustifications(matricule: string | null) {
  const [list, setList] = useState(current);

  useEffect(() => {
    listeners.push(setList);
    setList(current);
    return () => {
      listeners = listeners.filter((listener) => listener !== setList);
    };
  }, []);

  const mine = useMemo(
    () => (matricule ? list.filter((j) => j.matricule === matricule) : []),
    [list, matricule]
  );

  // Pas de backend pour faire progresser une demande : tout ce qui est
  // soumis depuis l'app reste "en_attente" - on ne simule pas une décision
  // qui n'a jamais réellement été prise par personne.
  const submit = useCallback(
    (input: { absenceDate: string; reason: string; attachmentUri?: string; occurrenceKey?: string }) => {
      if (!matricule) return;
      const entry: Justification = {
        id: `ABS-${Date.now()}`,
        matricule,
        submitted: "À l'instant",
        absenceDate: input.absenceDate,
        reason: input.reason,
        attachments: input.attachmentUri ? 1 : 0,
        attachmentUri: input.attachmentUri,
        occurrenceKey: input.occurrenceKey,
        status: "en_attente",
      };
      persist([entry, ...current]);
    },
    [matricule]
  );

  return { justifications: mine, submit, hydrated };
}
