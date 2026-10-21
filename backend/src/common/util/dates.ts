/** Porte les utilitaires date « calendrier » (pas d'heure) de `lib/dates.ts` — fonctions pures, aucune
 * dépendance DB. Les dates manipulées ici sont toujours des chaînes `YYYY-MM-DD` en heure LOCALE. */

function parseDate(dateIso: string): Date {
  const [a, m, j] = dateIso.split("-").map(Number);
  return new Date(a, m - 1, j);
}

export function dateISO(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const j = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${j}`;
}

/** Date du jour `YYYY-MM-DD` en heure LOCALE (fuseau de l'établissement, voir `config/fuseau.ts`) — jamais
 * `new Date().toISOString().slice(0, 10)`, qui donne la date UTC : la veille entre minuit et 1 h à Brazzaville. */
export function aujourdhui(): string {
  return dateISO(new Date());
}

/** Vrai pour une date de calendrier réelle au format strict `YYYY-MM-DD` (refuse « 2026-02-30 », « 2026-1-5 »). */
export function estDateCalendrier(valeur: unknown): valeur is string {
  if (typeof valeur !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(valeur)) return false;
  const [a, m, j] = valeur.split("-").map(Number);
  const d = new Date(a, m - 1, j);
  return d.getFullYear() === a && d.getMonth() === m - 1 && d.getDate() === j;
}

export function ajouterJours(dateIso: string, jours: number): string {
  const d = parseDate(dateIso);
  d.setDate(d.getDate() + jours);
  return dateISO(d);
}

/** Lundi de la semaine calendaire contenant `dateIso`. */
export function lundiDe(dateIso: string): string {
  const jour = parseDate(dateIso).getDay();
  return ajouterJours(dateIso, jour === 0 ? -6 : 1 - jour);
}

/** Minutes écoulées depuis minuit pour une heure `HH:MM`. */
export function minutes(heure: string): number {
  const [h, m] = heure.split(":").map(Number);
  return h * 60 + m;
}

/** Formate une `Date` en heure locale `HH:MM`. */
export function heureHM(d: Date): string {
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}
