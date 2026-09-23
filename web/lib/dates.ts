import type { Jour } from "./domain";

const JOURS_SEMAINE: (Jour | null)[] = [null, "lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi"];

export function pad(n: number): string {
  return String(n).padStart(2, "0");
}

/** Date locale au format YYYY-MM-DD (jamais toISOString, qui passe en UTC). */
export function dateISO(d: Date = new Date()): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function heureHM(d: Date = new Date()): string {
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function parseDate(iso: string): Date {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d);
}

export function dateHeure(dateIso: string, heure: string): Date {
  const d = parseDate(dateIso);
  const [h, min] = heure.split(":").map(Number);
  d.setHours(h, min, 0, 0);
  return d;
}

export function ajouterJours(dateIso: string, jours: number): string {
  const d = parseDate(dateIso);
  d.setDate(d.getDate() + jours);
  return dateISO(d);
}

export function jourDeLaSemaine(dateIso: string): Jour | null {
  return JOURS_SEMAINE[parseDate(dateIso).getDay()];
}

/** Lundi de la semaine contenant la date. */
export function lundiDe(dateIso: string): string {
  const jour = parseDate(dateIso).getDay();
  return ajouterJours(dateIso, jour === 0 ? -6 : 1 - jour);
}

export function minutes(heure: string): number {
  const [h, m] = heure.split(":").map(Number);
  return h * 60 + m;
}

export function chevauche(debutA: string, finA: string, debutB: string, finB: string): boolean {
  return minutes(debutA) < minutes(finB) && minutes(debutB) < minutes(finA);
}

export function formatDateLongue(dateIso: string): string {
  const s = parseDate(dateIso).toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" });
  return s.charAt(0).toUpperCase() + s.slice(1);
}

export function formatDateCourte(dateIso: string): string {
  return parseDate(dateIso).toLocaleDateString("fr-FR", { day: "2-digit", month: "short" });
}

export function formatHorodatage(iso: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  return `${d.toLocaleDateString("fr-FR", { day: "2-digit", month: "short" })} à ${heureHM(d)}`;
}
