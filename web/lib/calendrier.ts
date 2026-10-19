import { ajouterJours, dateISO, pad, parseDate } from "./dates";

export type CelluleMois = { date: string; horsMois: boolean; aujourdhui: boolean };

export function moisCourant(): string {
  const d = new Date();
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
}

/** `anneeMois` au format `"YYYY-MM"`, `delta` en mois (peut être négatif) — traverse les bornes d'année sans
 * cas particulier grâce au constructeur `Date` qui normalise un mois hors [0,11]. */
export function moisSuivant(anneeMois: string, delta: number): string {
  const [annee, mois] = anneeMois.split("-").map(Number);
  const d = new Date(annee, mois - 1 + delta, 1);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
}

export function moisLibelle(anneeMois: string): string {
  const [annee, mois] = anneeMois.split("-").map(Number);
  const s = new Date(annee, mois - 1, 1).toLocaleDateString("fr-FR", { month: "long", year: "numeric" });
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/** Premier et dernier jour civils du mois (pas la grille affichée, qui déborde sur les mois voisins). */
export function bornesMois(anneeMois: string): { debut: string; fin: string } {
  const [annee, mois] = anneeMois.split("-").map(Number);
  return { debut: `${annee}-${pad(mois)}-01`, fin: dateISO(new Date(annee, mois, 0)) };
}

/**
 * Grille d'un mois, lundi en tête (convention déjà utilisée partout ailleurs dans l'app) : toujours 6 semaines
 * pour une hauteur stable d'un mois à l'autre, en débordant sur les mois voisins (`horsMois`) plutôt que de
 * laisser des cases vides.
 */
export function matriceMois(anneeMois: string): CelluleMois[][] {
  const [annee, mois] = anneeMois.split("-").map(Number);
  const premierDuMois = dateISO(new Date(annee, mois - 1, 1));
  const jourSemaine = parseDate(premierDuMois).getDay(); // 0 = dimanche
  let curseur = ajouterJours(premierDuMois, jourSemaine === 0 ? -6 : 1 - jourSemaine);
  const aujourdhui = dateISO();

  const semaines: CelluleMois[][] = [];
  for (let s = 0; s < 6; s++) {
    const semaine: CelluleMois[] = [];
    for (let j = 0; j < 7; j++) {
      semaine.push({ date: curseur, horsMois: Number(curseur.slice(5, 7)) !== mois, aujourdhui: curseur === aujourdhui });
      curseur = ajouterJours(curseur, 1);
    }
    semaines.push(semaine);
  }
  return semaines;
}

export type JourFerie = { date: string; libelle: string };

/** Dimanche de Pâques (algorithme de Meeus/Jones/Butcher, calendrier grégorien) — sert à dériver les trois
 * fêtes mobiles du calendrier congolais plutôt que de les écrire en dur, pour rester exact au-delà de 2026. */
function dimanchePaques(annee: number): string {
  const a = annee % 19;
  const b = Math.floor(annee / 100);
  const c = annee % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const mois = Math.floor((h + l - 7 * m + 114) / 31);
  const jour = ((h + l - 7 * m + 114) % 31) + 1;
  return dateISO(new Date(annee, mois - 1, jour));
}

/**
 * Jours fériés légaux de la République du Congo (Brazzaville) pour une année donnée — vérifiés via
 * congopaie.com / ecolesaucongo.com / lepetitjournal.com (recherche 2026). Les fêtes mobiles (Pâques,
 * Ascension, Pentecôte) sont dérivées de `dimanchePaques` plutôt qu'écrites en dur.
 */
export function joursFeriesCongo(annee: number): JourFerie[] {
  const paques = dimanchePaques(annee);
  return [
    { date: `${annee}-01-01`, libelle: "Jour de l'An" },
    { date: ajouterJours(paques, 1), libelle: "Lundi de Pâques" },
    { date: `${annee}-05-01`, libelle: "Fête du Travail" },
    { date: ajouterJours(paques, 39), libelle: "Ascension" },
    { date: ajouterJours(paques, 50), libelle: "Lundi de Pentecôte" },
    { date: `${annee}-06-10`, libelle: "Journée de la Réconciliation" },
    { date: `${annee}-08-15`, libelle: "Fête Nationale" },
    { date: `${annee}-11-01`, libelle: "Toussaint" },
    { date: `${annee}-11-28`, libelle: "Fête de la République" },
    { date: `${annee}-12-25`, libelle: "Noël" },
  ].sort((x, y) => x.date.localeCompare(y.date));
}
