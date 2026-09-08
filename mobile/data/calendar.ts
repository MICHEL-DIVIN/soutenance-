// Miroir fidèle de academicYear / calendarEvents / upcomingMilestones
// (d:/archive/edutrack/lib/mock-data.ts).
export const academicYear = {
  current: "2024 - 2025",
  semester1: { start: "2024-09-15", end: "2025-01-31" },
  semester2: { start: "2025-02-01", end: "2025-06-30" },
};

export type CalendarEvent = { id: string; date: string; label: string; type: "ferie" | "evenement" };

export const calendarEvents: CalendarEvent[] = [
  { id: "cal-1", date: "2024-11-01", label: "Toussaint", type: "ferie" },
  { id: "cal-2", date: "2024-11-11", label: "Armistice", type: "ferie" },
  { id: "cal-3", date: "2024-11-12", label: "Conseil de classe S1", type: "evenement" },
  { id: "cal-4", date: "2024-12-21", label: "Vacances de Noël", type: "evenement" },
  { id: "cal-5", date: "2025-01-01", label: "Jour de l'An", type: "ferie" },
  { id: "cal-6", date: "2025-01-31", label: "Fin Semestre 1", type: "evenement" },
  { id: "cal-7", date: "2025-02-01", label: "Rentrée Semestre 2", type: "evenement" },
];

export const upcomingMilestones = [
  { title: "Fin Semestre 1", detail: "31 Janvier 2025", note: "Verrouillage des notes à 23h59." },
  { title: "Vacances d'Hiver", detail: "15 Fév - 03 Mars 2025" },
];
