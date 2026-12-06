import { useCallback, useEffect, useMemo, useState } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { Href } from "expo-router";
import { addDays, formatLongDate, isoDate, startOfDay } from "@/lib/academic";
import { HistoryEntry, upcomingOccurrences, useHistory } from "@/lib/history";
import { useJustifications } from "@/lib/justifications";
import { calendarEventsFor } from "@/data/calendar";
import { formatMinutes, slotLabel, slots, timetableSessions } from "@/data/timetable";
import { subjectByCode } from "@/data/subjects";
import { Student } from "@/data/students";

// Notifications de l'étudiant, construites à partir de ses vraies données
// (historique de présence, scans, justifications, emploi du temps,
// calendrier) plutôt que d'une liste figée : il n'y a pas de serveur de push,
// mais tout ce qui est affiché correspond à un événement réel de l'app.
// Seul l'état "lu" est stocké (AsyncStorage), même pattern singleton que
// les autres stores.
export type NotificationType = "ABSENCE" | "SYNC" | "JUSTIFICATION" | "SEANCE" | "CALENDRIER";

export type AppNotification = {
  id: string;
  type: NotificationType;
  title: string;
  body: string;
  createdAt: Date;
  href: Href;
  read: boolean;
};

const STORAGE_KEY = "eduka-etudiant:notifications-read";
const HISTORY_WINDOW_DAYS = 14;

let readIds: string[] = [];
let listeners: Array<(ids: string[]) => void> = [];

function emit() {
  listeners.forEach((l) => l(readIds));
}

AsyncStorage.getItem(STORAGE_KEY)
  .then((raw) => {
    if (raw) {
      try {
        readIds = JSON.parse(raw);
      } catch {
        readIds = [];
      }
    }
    emit();
  })
  .catch(() => {});

function persistRead(next: string[]) {
  readIds = next;
  emit();
  AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(next)).catch(() => {});
}

/** Créneau de la séance ("séance de 13h00 à 15h00") - le jour est donné par
 * l'en-tête de section de l'écran, l'heure affichée à gauche est celle de
 * l'envoi (fin de séance). */
function entryWhen(e: HistoryEntry) {
  const s = slots[e.session.slot];
  return `séance de ${formatMinutes(s.start)} à ${formatMinutes(s.end)}`;
}

export function buildNotifications(
  student: Student,
  history: HistoryEntry[],
  justifications: ReturnType<typeof useJustifications>["justifications"],
  records: { sessionId: string; date: string; scannedAt: string }[],
  now: Date
): Omit<AppNotification, "read">[] {
  const out: Omit<AppNotification, "read">[] = [];
  const since = addDays(startOfDay(now), -HISTORY_WINDOW_DAYS);

  history
    .filter((e) => e.start >= since && e.status === "absent")
    .forEach((e) => {
      out.push({
          id: `abs:${e.key}`,
          type: "ABSENCE",
          title: "Absence enregistrée",
          body: `${e.subject.name} · ${entryWhen(e)}. ${
            e.justification ? "Votre justification est en cours de traitement." : "Pensez à la justifier."
          }`,
          createdAt: e.end,
          href: e.justification
            ? "/(tabs)/presences"
            : {
                pathname: "/justifications",
                params: { occurrence: e.key, label: `${formatLongDate(e.date)} · ${slotLabel(e.session.slot)} - ${e.subject.name}` },
              },
      });
    });

  records.forEach((r) => {
    const session = timetableSessions.find((s) => s.id === r.sessionId);
    if (!session) return;
    out.push({
      id: `sync:${r.sessionId}@${r.date}`,
      type: "SYNC",
      title: "Présence en attente de sync",
      body: `${subjectByCode(session.subject).name} · scannée.`,
      createdAt: new Date(r.scannedAt),
      href: "/(tabs)/presences",
    });
  });

  justifications
    .filter((j) => /^ABS-\d{10,}$/.test(j.id))
    .forEach((j) => {
      out.push({
        id: `just:${j.id}`,
        type: "JUSTIFICATION",
        title: "Justification envoyée",
        body: `${j.reason} - ${j.absenceDate}`,
        createdAt: new Date(Number(j.id.slice(4))),
        href: "/justifications",
      });
    });

  // Rappel de la prochaine séance du jour, "publié" à 7 h.
  const next = upcomingOccurrences(student, now, 4).find((o) => isoDate(o.date) === isoDate(now));
  if (next) {
    const sevenAm = new Date(startOfDay(now));
    sevenAm.setHours(7);
    out.push({
      id: `seance:${next.key}`,
      type: "SEANCE",
      title: next.start <= now ? `En cours : ${next.subject.name}` : `Aujourd'hui : ${next.subject.name}`,
      body: `${slotLabel(next.session.slot)} · ${next.session.room} - ${next.session.teacher}`,
      createdAt: sevenAm < now ? sevenAm : now,
      href: next.start <= now ? "/(tabs)/scanner" : "/(tabs)/emploi-du-temps",
    });
  }

  // Événements du calendrier dans les 3 prochaines semaines, annoncés une semaine avant.
  calendarEventsFor(now)
    .filter((ev) => ev.date >= startOfDay(now) && ev.date <= addDays(now, 21))
    .forEach((ev) => {
      const announced = addDays(ev.date, -7);
      out.push({
        id: `cal:${ev.id}:${isoDate(ev.date)}`,
        type: "CALENDRIER",
        title: ev.label,
        body: `${formatLongDate(ev.date)}${ev.note ? ` · ${ev.note}` : ""}`,
        createdAt: announced < now ? announced : startOfDay(now),
        href: "/calendrier",
      });
    });

  return out.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
}

const WEEKDAYS = ["dimanche", "lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi"];
const MONTHS = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."];

function dayHeader(d: Date, now: Date) {
  const diff = Math.round((startOfDay(now).getTime() - startOfDay(d).getTime()) / 86400000);
  const date = `${WEEKDAYS[d.getDay()]} ${d.getDate()} ${MONTHS[d.getMonth()]}`;
  if (diff <= 0) return { title: "Aujourd'hui", date };
  if (diff === 1) return { title: "Hier", date };
  return { title: date.charAt(0).toUpperCase() + date.slice(1), date: "" };
}

/** Regroupe les notifications par jour (écran complet et panneau latéral). */
export function buildSections(items: AppNotification[], now: Date) {
  const map = new Map<string, { title: string; date: string; data: AppNotification[] }>();
  for (const item of items) {
    const h = dayHeader(item.createdAt, now);
    const key = h.title + h.date;
    const bucket = map.get(key) ?? { ...h, data: [] };
    bucket.data.push(item);
    map.set(key, bucket);
  }
  return Array.from(map.values());
}

export function useNotifications(student: Student | null) {
  const { history, now, records } = useHistory(student);
  const { justifications } = useJustifications(student?.matricule ?? null);
  const [read, setRead] = useState(readIds);

  useEffect(() => {
    listeners.push(setRead);
    setRead(readIds);
    return () => {
      listeners = listeners.filter((l) => l !== setRead);
    };
  }, []);

  const items: AppNotification[] = useMemo(() => {
    if (!student) return [];
    return buildNotifications(student, history, justifications, records, now).map((n) => ({
      ...n,
      read: read.includes(n.id),
    }));
    // `now` évolue avec l'historique (rafraîchi chaque minute).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [student, history, justifications, records, read]);

  const unreadCount = items.filter((n) => !n.read).length;

  const readOne = useCallback((id: string) => {
    if (!readIds.includes(id)) persistRead([...readIds, id]);
  }, []);

  const readAll = useCallback(() => {
    persistRead([...new Set([...readIds, ...items.map((n) => n.id)])]);
  }, [items]);

  return { items, unreadCount, readOne, readAll, now };
}
