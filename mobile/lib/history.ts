import { useEffect, useMemo, useState } from "react";
import {
  academicYearStart,
  addDays,
  isoDate,
  semesterOf,
  semesterRange,
  startOfDay,
  startOfWeek,
  templateDay,
  Semester,
} from "@/lib/academic";
import { AttendanceRecord, useAttendance } from "@/lib/attendance";
import { useJustifications } from "@/lib/justifications";
import { Student } from "@/data/students";
import { slots, sessionsForClass, TimetableSession } from "@/data/timetable";
import { Subject, subjectByCode } from "@/data/subjects";
import { Justification } from "@/data/justifications";

// Historique de présence daté d'un étudiant, reconstruit depuis la rentrée :
// chaque occurrence passée de sa semaine type reçoit un statut. Sans backend,
// les statuts "officiels" (présent / absent / justifié) sont un mock
// déterministe (même étudiant + même séance + même date = toujours le même
// résultat, d'un lancement à l'autre). Un scan fait depuis l'app remplace ce
// statut par "En attente de sync" : il n'a été transmis à aucun serveur, et
// l'app le dit plutôt que de le présenter comme validé par l'établissement.
export type AttendanceStatus = "present" | "absent" | "justifie" | "sync";

export type Occurrence = {
  key: string;
  session: TimetableSession;
  subject: Subject;
  date: Date;
  start: Date;
  end: Date;
};

export type HistoryEntry = Occurrence & {
  status: AttendanceStatus;
  /** Absence pour laquelle une justification a été envoyée depuis l'app. */
  justification?: Justification;
};

export type Period = "today" | "week" | "month" | "S1" | "S2";

export const PERIOD_LABELS: Record<Period, string> = {
  today: "Aujourd'hui",
  week: "Cette semaine",
  month: "Ce mois",
  S1: "S1",
  S2: "S2",
};

// Assiduité de base par étudiant — cohérente avec le web, où Sarah Martin et
// Ibrahim Ba cumulent des absences (studentAttendanceHistory).
const RELIABILITY: Record<string, number> = {
  "L3-2023-045": 0.95,
  "L3-2023-089": 0.89,
  "L3-2023-112": 0.92,
  "L3-2023-118": 0.97,
  "M1-2023-058": 0.97,
  "M1-2023-067": 0.91,
  "M1-2023-021": 0.96,
  "M1-2023-034": 0.8,
};

/** Hash FNV-1a → [0, 1), stable d'un lancement à l'autre. */
function rand(seed: string) {
  let h = 0x811c9dc5;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return ((h >>> 0) % 100000) / 100000;
}

export function makeOccurrence(session: TimetableSession, day: Date): Occurrence {
  const date = startOfDay(day);
  const start = new Date(date);
  start.setMinutes(slots[session.slot].start);
  const end = new Date(date);
  end.setMinutes(slots[session.slot].end);
  return {
    key: `${session.id}@${isoDate(date)}`,
    session,
    subject: subjectByCode(session.subject),
    date,
    start,
    end,
  };
}

/** Occurrences de la semaine type d'une classe entre deux dates incluses. */
export function occurrencesBetween(className: string, from: Date, to: Date): Occurrence[] {
  const mine = sessionsForClass(className);
  const out: Occurrence[] = [];
  for (let d = startOfDay(from); d <= to; d = addDays(d, 1)) {
    const tDay = templateDay(d);
    const sem = semesterOf(d);
    if (tDay === null || !sem) continue;
    for (const s of mine) {
      if (s.day === tDay && s.semester === sem) out.push(makeOccurrence(s, d));
    }
  }
  return out;
}

function seededStatus(matricule: string, occ: Occurrence): { status: AttendanceStatus } {
  const base = RELIABILITY[matricule] ?? 0.9;
  const subjectBias = (rand(`${matricule}|${occ.subject.code}`) - 0.5) * 0.14;
  const p = Math.min(0.99, Math.max(0.45, base + subjectBias));
  const r = rand(`${matricule}|${occ.key}`);
  const r2 = rand(`${occ.key}|${matricule}|2`);
  if (r < p) return { status: "present" };
  return { status: r2 < 0.45 ? "justifie" : "absent" };
}

export function buildHistory(
  student: Student,
  scans: AttendanceRecord[],
  justifications: Justification[],
  now: Date
): HistoryEntry[] {
  const occurrences = occurrencesBetween(student.className, academicYearStart(now), now);
  const entries: HistoryEntry[] = [];
  for (const occ of occurrences) {
    if (occ.start > now) continue;
    const scan = scans.find((s) => s.sessionId === occ.session.id && s.date === isoDate(occ.date));
    if (scan) {
      entries.push({ ...occ, status: "sync" });
      continue;
    }
    // Séance en cours sans scan : pas encore de statut, elle est proposée au
    // scan sur l'accueil plutôt que marquée absente prématurément.
    if (occ.end > now) continue;
    const seeded = seededStatus(student.matricule, occ);
    const justification =
      seeded.status === "absent" ? justifications.find((j) => j.occurrenceKey === occ.key) : undefined;
    entries.push({ ...occ, ...seeded, justification });
  }
  return entries.sort((a, b) => b.start.getTime() - a.start.getTime());
}

export function periodRange(period: Period, now: Date): { start: Date; end: Date } {
  switch (period) {
    case "today":
      return { start: startOfDay(now), end: addDays(startOfDay(now), 1) };
    case "week":
      return { start: startOfWeek(now), end: addDays(startOfWeek(now), 7) };
    case "month":
      return { start: new Date(now.getFullYear(), now.getMonth(), 1), end: new Date(now.getFullYear(), now.getMonth() + 1, 1) };
    default: {
      const r = semesterRange(period as Semester, now);
      return { start: r.start, end: addDays(r.end, 1) };
    }
  }
}

export function filterByPeriod<T extends { start: Date }>(entries: T[], period: Period, now: Date): T[] {
  const { start, end } = periodRange(period, now);
  return entries.filter((e) => e.start >= start && e.start < end);
}

/** Taux d'assiduité : présences (scans compris) sur les séances dues, les
 * absences justifiées étant retirées du dénominateur. Pas de notion de
 * retard : on est présent ou absent. */
export function attendanceRate(entries: HistoryEntry[]): number | null {
  const counted = entries.filter((e) => e.status !== "justifie");
  if (counted.length === 0) return null;
  const attended = counted.filter((e) => e.status !== "absent").length;
  return Math.round((attended / counted.length) * 100);
}

export function countByStatus(entries: HistoryEntry[]) {
  const counts: Record<AttendanceStatus, number> = { present: 0, absent: 0, justifie: 0, sync: 0 };
  entries.forEach((e) => counts[e.status]++);
  return counts;
}

/** Horloge qui se rafraîchit toutes les 30 s : "séance en cours" et
 * historique suivent l'heure réelle sans relancer l'app. */
export function useNow(intervalMs = 30000) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), intervalMs);
    return () => clearInterval(id);
  }, [intervalMs]);
  return now;
}

export function useHistory(student: Student | null) {
  const now = useNow();
  const { records } = useAttendance(student?.matricule ?? null);
  const { justifications } = useJustifications(student?.matricule ?? null);
  const minuteKey = Math.floor(now.getTime() / 60000);

  const history = useMemo(
    () => (student ? buildHistory(student, records, justifications, now) : []),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [student?.matricule, records, justifications, minuteKey]
  );

  return { history, now, records };
}

/** Séance en cours puis prochaines séances (sur 14 jours). */
export function upcomingOccurrences(student: Student, now: Date, limit = 3) {
  const list = occurrencesBetween(student.className, startOfDay(now), addDays(now, 14));
  return list
    .filter((o) => o.end > now)
    .sort((a, b) => a.start.getTime() - b.start.getTime())
    .slice(0, limit);
}

export const STATUS_LABEL: Record<AttendanceStatus, string> = {
  present: "Présent",
  absent: "Absent",
  justifie: "Justifié",
  sync: "En attente de sync",
};
