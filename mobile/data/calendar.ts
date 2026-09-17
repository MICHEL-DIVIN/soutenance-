// Reprend academicYear / calendarEvents / upcomingMilestones du web
// (lib/mock-data.ts), mêmes libellés et mêmes jours — mais positionnés sur
// l'année académique en cours (calculée depuis la date de l'appareil)
// plutôt que figés sur 2024-2025, pour rester cohérent avec l'historique de
// présence daté du mobile.
import { academicYearStart } from "@/lib/academic";

export type CalendarEventType = "ferie" | "evenement" | "vacances";
export type CalendarEvent = { id: string; date: Date; label: string; type: CalendarEventType; note?: string };

/** month: 1-12 ; les mois 9-12 tombent la 1re année civile, 1-8 la seconde. */
const TEMPLATE: { id: string; month: number; day: number; label: string; type: CalendarEventType; note?: string }[] = [
  { id: "cal-0", month: 9, day: 1, label: "Rentrée Semestre 1", type: "evenement" },
  { id: "cal-1", month: 11, day: 1, label: "Toussaint", type: "ferie" },
  { id: "cal-2", month: 11, day: 11, label: "Armistice", type: "ferie" },
  { id: "cal-3", month: 11, day: 12, label: "Conseil de classe S1", type: "evenement" },
  { id: "cal-4", month: 12, day: 21, label: "Vacances de Noël", type: "vacances" },
  { id: "cal-5", month: 1, day: 1, label: "Jour de l'An", type: "ferie" },
  { id: "cal-6", month: 1, day: 31, label: "Fin Semestre 1", type: "evenement", note: "Verrouillage des notes à 23h59." },
  { id: "cal-7", month: 2, day: 1, label: "Rentrée Semestre 2", type: "evenement" },
  { id: "cal-8", month: 2, day: 15, label: "Vacances d'Hiver", type: "vacances", note: "Jusqu'au 3 mars." },
  { id: "cal-9", month: 6, day: 30, label: "Fin Semestre 2", type: "evenement" },
];

export function calendarEventsFor(ref: Date): CalendarEvent[] {
  const y = academicYearStart(ref).getFullYear();
  return TEMPLATE.map((e) => ({
    id: e.id,
    label: e.label,
    type: e.type,
    note: e.note,
    date: new Date(e.month >= 9 ? y : y + 1, e.month - 1, e.day),
  })).sort((a, b) => a.date.getTime() - b.date.getTime());
}
