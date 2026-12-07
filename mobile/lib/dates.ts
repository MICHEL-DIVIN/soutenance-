const pad = (n: number) => String(n).padStart(2, "0");

export function dateISO(d: Date = new Date()) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function parseDate(iso: string) {
  // L'API renvoie parfois un horodatage complet (« 2026-03-12T10:15:00.000Z » : date de signature, de saisie) plutôt qu'un
  // jour « 2026-03-12 ». On le ramène au jour local, sans quoi le découpage sur les tirets donnait « NaN undefined ».
  if (iso.includes("T")) {
    const t = new Date(iso);
    return new Date(t.getFullYear(), t.getMonth(), t.getDate());
  }
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d);
}

export function ajouterJours(iso: string, jours: number) {
  const d = parseDate(iso);
  d.setDate(d.getDate() + jours);
  return dateISO(d);
}

export function lundiDe(iso: string) {
  const jour = parseDate(iso).getDay();
  return ajouterJours(iso, jour === 0 ? -6 : 1 - jour);
}

export function dateHeure(iso: string, heure: string) {
  const d = parseDate(iso);
  const [h, m] = heure.split(":").map(Number);
  d.setHours(h, m, 0, 0);
  return d;
}

const JOURS = ["dimanche", "lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi"];
const MOIS = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."];

/** Nom complet du jour de semaine, capitalisé (« Jeudi »). */
export function nomJour(iso: string) {
  const j = JOURS[parseDate(iso).getDay()];
  return j.charAt(0).toUpperCase() + j.slice(1);
}

const MOIS_LONG = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];

/** « Septembre 2026 ». */
export function libelleMois(iso: string) {
  const d = parseDate(iso);
  const m = MOIS_LONG[d.getMonth()];
  return `${m.charAt(0).toUpperCase()}${m.slice(1)} ${d.getFullYear()}`;
}

/** « Lundi 14 sept. » - formaté à la main : Intl n'est pas garanti complet sur tous les moteurs JS mobiles. */
export function formatJour(iso: string) {
  const d = parseDate(iso);
  const jour = JOURS[d.getDay()];
  return `${jour.charAt(0).toUpperCase()}${jour.slice(1)} ${d.getDate()} ${MOIS[d.getMonth()]}`;
}

export function formatCourt(iso: string) {
  const d = parseDate(iso);
  return `${d.getDate()} ${MOIS[d.getMonth()]}`;
}

export function libelleRelatif(iso: string, aujourdhui = dateISO()) {
  if (iso === aujourdhui) return "Aujourd'hui";
  if (iso === ajouterJours(aujourdhui, 1)) return "Demain";
  if (iso === ajouterJours(aujourdhui, -1)) return "Hier";
  return formatJour(iso);
}

const TOLERANCE_MS = 30 * 60_000;

/** Même règle que l'API (CU23). */
export function peutDemarrer(s: { statut: string; date: string; heureDebut: string; heureFin: string }, maintenant = new Date()) {
  if (s.statut !== "prevue" || s.date !== dateISO(maintenant)) return false;
  return maintenant.getTime() >= dateHeure(s.date, s.heureDebut).getTime() - TOLERANCE_MS && maintenant.getTime() < dateHeure(s.date, s.heureFin).getTime();
}
