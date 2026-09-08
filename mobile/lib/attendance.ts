import { useCallback, useEffect, useState } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { classBase } from "@/data/students";
import { timetableSessions, TimetableSession } from "@/data/timetable";

// Même pattern singleton + AsyncStorage que lib/session.ts et
// lib/justifications.ts — cohérent avec l'esprit useSharedX() du web.
const STORAGE_KEY = "eduka-etudiant:attendance";

// Format du QR affiché en salle : "EDUKA-SEANCE:<id de la séance>", le même
// id que dans data/timetable.ts — pas un jeton opaque, pour rester lisible
// et débogable, cohérent avec le reste de l'app qui ne cache jamais ses
// identifiants réels.
const QR_PREFIX = "EDUKA-SEANCE:";

export type AttendanceRecord = {
  sessionId: string;
  matricule: string;
  scannedAt: string;
};

let current: AttendanceRecord[] = [];
let hydrated = false;
let listeners: Array<(list: AttendanceRecord[]) => void> = [];

function emit() {
  listeners.forEach((listener) => listener(current));
}

AsyncStorage.getItem(STORAGE_KEY)
  .then((raw) => {
    if (raw) {
      try {
        current = JSON.parse(raw);
      } catch {
        // JSON corrompu : on repart d'une liste vide plutôt que de planter.
      }
    }
    hydrated = true;
    emit();
  })
  .catch(() => {
    hydrated = true;
    emit();
  });

function persist(next: AttendanceRecord[]) {
  current = next;
  emit();
  AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(next)).catch(() => {});
}

export function buildSessionQrPayload(sessionId: string) {
  return `${QR_PREFIX}${sessionId}`;
}

export type ScanOutcome =
  | { ok: true; session: TimetableSession }
  | { ok: false; reason: "format" | "inconnue" | "autre-classe" | "deja-validee" };

/** Logique pure (aucune dépendance caméra) : décode le contenu d'un QR et
 * détermine si l'étudiant peut valider sa présence sur la séance visée.
 * Séparée du composant scanner pour rester testable sans matériel caméra. */
export function evaluateScan(
  raw: string,
  studentClassName: string,
  alreadyValidatedIds: string[]
): ScanOutcome {
  if (!raw.startsWith(QR_PREFIX)) return { ok: false, reason: "format" };
  const sessionId = raw.slice(QR_PREFIX.length);
  const session = timetableSessions.find((s) => s.id === sessionId);
  if (!session) return { ok: false, reason: "inconnue" };

  const base = classBase(studentClassName);
  const belongsToClass = session.classe
    .split("+")
    .map((c) => c.trim())
    .includes(base);
  if (!belongsToClass) return { ok: false, reason: "autre-classe" };

  if (alreadyValidatedIds.includes(sessionId)) return { ok: false, reason: "deja-validee" };

  return { ok: true, session };
}

export function useAttendance(matricule: string | null) {
  const [list, setList] = useState(current);

  useEffect(() => {
    listeners.push(setList);
    return () => {
      listeners = listeners.filter((listener) => listener !== setList);
    };
  }, []);

  const mine = matricule ? list.filter((a) => a.matricule === matricule) : [];
  const validatedSessionIds = mine.map((a) => a.sessionId);

  const validate = useCallback(
    (raw: string, studentClassName: string): ScanOutcome => {
      if (!matricule) return { ok: false, reason: "format" };
      const outcome = evaluateScan(raw, studentClassName, validatedSessionIds);
      if (outcome.ok) {
        persist([
          ...current,
          { sessionId: outcome.session.id, matricule, scannedAt: new Date().toISOString() },
        ]);
      }
      return outcome;
    },
    [matricule, validatedSessionIds]
  );

  return { records: mine, validatedSessionIds, validate, hydrated };
}
