// Utilitaires de calendrier — calculs de grille purs, sans dépendance à une
// bibliothèque externe, réutilisés par la page Calendrier Académique et par
// les mini-calendriers embarqués dans les autres écrans.

export type CalendarCell = { date: Date; inMonth: boolean };

export const WEEKDAY_LABELS_SHORT = ["L", "M", "M", "J", "V", "S", "D"];
export const WEEKDAY_LABELS_FULL = ["LUN", "MAR", "MER", "JEU", "VEN", "SAM", "DIM"];

export function toISODate(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(
    date.getDate()
  ).padStart(2, "0")}`;
}

export function parseISODate(iso: string): Date {
  const [year, month, day] = iso.split("-").map(Number);
  return new Date(year, month - 1, day);
}

export function formatDateFR(iso: string): string {
  return parseISODate(iso).toLocaleDateString("fr-FR", { day: "numeric", month: "short", year: "numeric" });
}

export function isSameDay(a: Date, b: Date): boolean {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}

export function startOfMonth(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), 1);
}

export function addMonths(date: Date, count: number): Date {
  return new Date(date.getFullYear(), date.getMonth() + count, 1);
}

export function addWeeks(date: Date, count: number): Date {
  const next = new Date(date);
  next.setDate(next.getDate() + count * 7);
  return next;
}

export function addYears(date: Date, count: number): Date {
  return new Date(date.getFullYear() + count, date.getMonth(), date.getDate());
}

export function startOfWeek(date: Date): Date {
  const offset = (date.getDay() + 6) % 7; // Lundi = 0
  const monday = new Date(date);
  monday.setDate(date.getDate() - offset);
  return monday;
}

/** Grille de 42 (ou 35) cellules pour un mois donné, jours hors-mois inclus pour compléter les semaines. */
export function getMonthMatrix(anchor: Date): CalendarCell[] {
  const year = anchor.getFullYear();
  const month = anchor.getMonth();
  const firstWeekday = (new Date(year, month, 1).getDay() + 6) % 7;
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const daysInPrevMonth = new Date(year, month, 0).getDate();

  const cells: CalendarCell[] = [];
  for (let i = firstWeekday - 1; i >= 0; i--) {
    cells.push({ date: new Date(year, month - 1, daysInPrevMonth - i), inMonth: false });
  }
  for (let day = 1; day <= daysInMonth; day++) {
    cells.push({ date: new Date(year, month, day), inMonth: true });
  }
  let nextDay = 1;
  while (cells.length % 7 !== 0) {
    cells.push({ date: new Date(year, month + 1, nextDay), inMonth: false });
    nextDay += 1;
  }
  return cells;
}

export function getWeekDays(anchor: Date): Date[] {
  const monday = startOfWeek(anchor);
  return Array.from({ length: 7 }, (_, i) => {
    const d = new Date(monday);
    d.setDate(monday.getDate() + i);
    return d;
  });
}

export function formatMonthYear(date: Date): string {
  const label = date.toLocaleDateString("fr-FR", { month: "long", year: "numeric" });
  return label.charAt(0).toUpperCase() + label.slice(1);
}

export function formatWeekRange(anchor: Date): string {
  const days = getWeekDays(anchor);
  const start = days[0];
  const end = days[6];
  const sameMonth = start.getMonth() === end.getMonth();
  const startLabel = start.toLocaleDateString("fr-FR", sameMonth ? { day: "numeric" } : { day: "numeric", month: "short" });
  const endLabel = end.toLocaleDateString("fr-FR", { day: "numeric", month: "short", year: "numeric" });
  return `${startLabel} - ${endLabel}`;
}
