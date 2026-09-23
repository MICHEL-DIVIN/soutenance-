// Repères de dates calculés à partir de la date réelle de l'appareil : année
// académique (1er septembre → 30 juin), semestres, semaine, libellés
// français. Tout l'historique de présence en dépend, pour que les filtres
// "Aujourd'hui / Cette semaine / Ce mois / S1 / S2" portent sur de vraies dates.
export type Semester = "S1" | "S2";

const MONTHS_SHORT = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."];
const MONTHS_LONG = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];
const WEEKDAYS_LONG = ["Dimanche", "Lundi", "Mardi", "Mercredi", "Jeudi", "Vendredi", "Samedi"];

export function isoDate(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export function fromIso(iso: string) {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d);
}

export function startOfDay(d: Date) {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

export function addDays(d: Date, n: number) {
  const next = new Date(d);
  next.setDate(next.getDate() + n);
  return next;
}

/** Lundi de la semaine de `d`. */
export function startOfWeek(d: Date) {
  const day = d.getDay();
  return addDays(startOfDay(d), day === 0 ? -6 : 1 - day);
}

/** Index de la semaine type (0 = Lundi … 4 = Vendredi), null le week-end. */
export function templateDay(d: Date): number | null {
  const day = d.getDay();
  return day >= 1 && day <= 5 ? day - 1 : null;
}

export function minutesOfDay(d: Date) {
  return d.getHours() * 60 + d.getMinutes();
}

export function academicYearStart(ref: Date) {
  const y = ref.getMonth() >= 8 ? ref.getFullYear() : ref.getFullYear() - 1;
  return new Date(y, 8, 1);
}

export function academicYearLabel(ref: Date) {
  const y = academicYearStart(ref).getFullYear();
  return `${y} - ${y + 1}`;
}

export function semesterRange(sem: Semester, ref: Date) {
  const y = academicYearStart(ref).getFullYear();
  return sem === "S1"
    ? { start: new Date(y, 8, 1), end: new Date(y + 1, 0, 31) }
    : { start: new Date(y + 1, 1, 1), end: new Date(y + 1, 5, 30) };
}

/** Semestre d'une date, null pendant les vacances d'été (juillet-août). */
export function semesterOf(d: Date): Semester | null {
  const m = d.getMonth();
  if (m >= 8 || m === 0) return "S1";
  if (m >= 1 && m <= 5) return "S2";
  return null;
}

export function formatShortDate(d: Date) {
  return `${d.getDate()} ${MONTHS_SHORT[d.getMonth()]}`;
}

export function formatLongDate(d: Date) {
  return `${WEEKDAYS_LONG[d.getDay()]} ${d.getDate()} ${MONTHS_LONG[d.getMonth()]} ${d.getFullYear()}`;
}

export function monthLabel(d: Date) {
  return `${MONTHS_LONG[d.getMonth()]} ${d.getFullYear()}`;
}

/** "Aujourd'hui", "Hier", sinon "12 sept." */
export function relativeDayLabel(d: Date, now: Date) {
  const diff = Math.round((startOfDay(now).getTime() - startOfDay(d).getTime()) / 86400000);
  if (diff === 0) return "Aujourd'hui";
  if (diff === 1) return "Hier";
  return formatShortDate(d);
}

export function weekdayLong(d: Date) {
  return WEEKDAYS_LONG[d.getDay()];
}
