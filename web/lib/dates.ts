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

/** Date avec l'année, en toutes lettres (« 14 juillet 2003 ») : date de naissance, date d'inscription. */
export function formatDateComplete(dateIso: string): string {
  return parseDate(dateIso.slice(0, 10)).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" });
}

export function formatDateCourte(dateIso: string): string {
  return parseDate(dateIso).toLocaleDateString("fr-FR", { day: "2-digit", month: "short" });
}

export function formatHorodatage(iso: string | null): string {
  if (!iso) return "-";
  const d = new Date(iso);
  return `${d.toLocaleDateString("fr-FR", { day: "2-digit", month: "short" })} à ${heureHM(d)}`;
}

/** Heure d'un pointage : l'API renvoie un horodatage complet (« 2026-11-27T09:20:00.000Z »), l'ancien serveur
 * une heure « HH:MM » - les deux s'affichent « 10:20 », à l'heure locale. */
export function formatHeure(valeur: string | null | undefined): string {
  if (!valeur) return "-";
  if (!valeur.includes("T")) return valeur.slice(0, 5);
  const d = new Date(valeur);
  return Number.isNaN(d.getTime()) ? valeur : heureHM(d);
}

/** Date seule, lisible (« 10 sept. 2026 »), qu'on reçoive « 2026-09-10 » ou un horodatage complet. */
export function formatDate(valeur: string | null | undefined): string {
  if (!valeur) return "-";
  const d = valeur.includes("T") ? new Date(valeur) : parseDate(valeur.slice(0, 10));
  return Number.isNaN(d.getTime()) ? valeur : d.toLocaleDateString("fr-FR", { day: "numeric", month: "short", year: "numeric" });
}

/** Durée en heures décimales → « 8 h », « 1 h 30 », « 45 min » (jamais « 0.0166666 h »). */
export function formatHeures(heures: number): string {
  const total = Math.round(heures * 60);
  const h = Math.floor(total / 60);
  const m = total % 60;
  if (h === 0 && m > 0) return `${m} min`;
  return m === 0 ? `${h} h` : `${h} h ${String(m).padStart(2, "0")}`;
}
