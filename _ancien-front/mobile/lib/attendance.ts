import { useCallback, useEffect, useMemo, useState } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { isoDate, minutesOfDay, templateDay } from "@/lib/academic";
import { sessionConcerns, slots, timetableSessions, TimetableSession } from "@/data/timetable";

// Même pattern singleton + AsyncStorage que lib/session.ts. Un scan vaut pour
// UNE occurrence datée d'une séance (séance ts-1 du lundi 14), plus pour la
// séance "en général" comme dans la première version.
const STORAGE_KEY = "eduka-etudiant:attendance";

// Format du QR affiché en salle : "EDUKA-SEANCE:<id de la séance>".
const QR_PREFIX = "EDUKA-SEANCE:";

export type AttendanceRecord = {
  sessionId: string;
  matricule: string;
  /** Date de l'occurrence (YYYY-MM-DD). */
  date: string;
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
        const parsed = JSON.parse(raw) as Partial<AttendanceRecord>[];
        // Les scans de la première version n'avaient pas de date :
        // on les rattache au jour du scan plutôt que de les perdre.
        current = parsed
          .filter((r) => r.sessionId && r.matricule && r.scannedAt)
          .map((r) => ({
            sessionId: r.sessionId!,
            matricule: r.matricule!,
            scannedAt: r.scannedAt!,
            date: r.date ?? isoDate(new Date(r.scannedAt!)),
          }));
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

export type ScanRefusal = "format" | "inconnue" | "autre-classe" | "pas-aujourdhui" | "terminee" | "deja-validee";

export type ScanOutcome =
  | { ok: true; session: TimetableSession }
  | { ok: false; reason: ScanRefusal };

/** Logique pure (aucune dépendance caméra) : décode un QR et décide si
 * l'étudiant peut valider sa présence à la séance du jour visée. */
export function evaluateScan(
  raw: string,
  studentClassName: string,
  alreadyScannedToday: string[],
  now: Date
): ScanOutcome {
  if (!raw.startsWith(QR_PREFIX)) return { ok: false, reason: "format" };
  const sessionId = raw.slice(QR_PREFIX.length);
  const session = timetableSessions.find((s) => s.id === sessionId);
  if (!session) return { ok: false, reason: "inconnue" };
  if (!sessionConcerns(session, studentClassName)) return { ok: false, reason: "autre-classe" };
  if (templateDay(now) !== session.day) return { ok: false, reason: "pas-aujourdhui" };
  const minutes = minutesOfDay(now);
  if (minutes >= slots[session.slot].end) return { ok: false, reason: "terminee" };
  if (alreadyScannedToday.includes(sessionId)) return { ok: false, reason: "deja-validee" };
  return { ok: true, session };
}

export function useAttendance(matricule: string | null) {
  const [list, setList] = useState(current);

  useEffect(() => {
    listeners.push(setList);
    setList(current);
    return () => {
      listeners = listeners.filter((listener) => listener !== setList);
    };
  }, []);

  const records = useMemo(
    () => (matricule ? list.filter((a) => a.matricule === matricule) : []),
    [list, matricule]
  );

  const validate = useCallback(
    (raw: string, studentClassName: string): ScanOutcome => {
      if (!matricule) return { ok: false, reason: "format" };
      const now = new Date();
      const today = isoDate(now);
      const scannedToday = current
        .filter((r) => r.matricule === matricule && r.date === today)
        .map((r) => r.sessionId);
      const outcome = evaluateScan(raw, studentClassName, scannedToday, now);
      if (outcome.ok) {
        persist([
          ...current,
          {
            sessionId: outcome.session.id,
            matricule,
            date: today,
            scannedAt: now.toISOString(),
          },
        ]);
      }
      return outcome;
    },
    [matricule]
  );

  return { records, validate, hydrated };
}
