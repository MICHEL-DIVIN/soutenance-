/** Porte `anneeCourante`/`semestreCourant` de `lib/server/regles.ts` - logique pure, aucune dépendance DB. */

import type { Niveau, PariteSemestre } from "./entities/enums.js";

type Periode = { id: string; dateDebut: string; dateFin: string };

function dansIntervalle<T extends Periode>(periodes: T[], maintenant: string): T | undefined {
  return periodes.find((p) => p.dateDebut <= maintenant && maintenant <= p.dateFin);
}

/** En cours en priorité ; sinon la période passée la plus récente (année déjà terminée) ; sinon `null`. */
export function periodeCourante<T extends Periode>(periodes: T[], maintenant: string): T | null {
  const enCours = dansIntervalle(periodes, maintenant);
  if (enCours) return enCours;

  const passees = periodes.filter((p) => p.dateFin < maintenant).sort((a, b) => (a.dateFin < b.dateFin ? 1 : -1));
  return passees[0] ?? null;
}

/** Comme `periodeCourante`, avec en plus un repli sur la prochaine période à venir la plus proche (utile pour
 * le semestre : hors de toute période active, on veut plutôt le semestre qui arrive que le dernier passé). */
export function periodeCouranteOuProchaine<T extends Periode>(periodes: T[], maintenant: string): T | null {
  const enCours = dansIntervalle(periodes, maintenant);
  if (enCours) return enCours;

  const avenir = periodes.filter((p) => p.dateDebut > maintenant).sort((a, b) => (a.dateDebut > b.dateDebut ? 1 : -1));
  if (avenir[0]) return avenir[0];

  return periodeCourante(periodes, maintenant);
}

// ---------------------------------------------------------------------------------------------------------
// Créneaux (EmploiDuTemps) et séances (Seance)
// ---------------------------------------------------------------------------------------------------------

type Creneau = { heureDebut: string; heureFin: string };

/** Chevauchement STRICT de deux plages `HH:MM` : deux créneaux qui se touchent bord à bord (10:00-12:00 et
 * 12:00-14:00) ne sont pas en conflit. */
export function chevauche(a: Creneau, b: Creneau): boolean {
  return a.heureDebut < b.heureFin && b.heureDebut < a.heureFin;
}

const JOUR_VERS_INDEX_JS: Record<string, number> = { dimanche: 0, lundi: 1, mardi: 2, mercredi: 3, jeudi: 4, vendredi: 5, samedi: 6 };

/**
 * Porte `genererSeances` de `lib/server/regles.ts` (matérialisation) : toutes les dates `YYYY-MM-DD`
 * correspondant au jour de semaine du créneau, entre les bornes du semestre (incluses). Fonction pure - la
 * construction en `Date` locale (pas `new Date("YYYY-MM-DD")`, qui est UTC) évite tout décalage de fuseau.
 */
/** Combine une date `YYYY-MM-DD` et une heure `HH:MM` en `Date` LOCALE - jamais `new Date("YYYY-MM-DDTHH:MM")`,
 * qui est UTC. Doublon volontaire de `pointage/regles.ts::combinerDateHeure` : éviter un import inter-module
 * pour une fonction de 4 lignes n'a pas paru justifier la dépendance. */
export function combinerDateHeure(date: string, heure: string): Date {
  const [a, m, j] = date.split("-").map(Number);
  const [h, min] = heure.split(":").map(Number);
  return new Date(a, m - 1, j, h, min, 0, 0);
}

export function finDeSeance(seance: { date: string; heureFin: string }): Date {
  return combinerDateHeure(seance.date, seance.heureFin);
}

/**
 * Séance non assurée : toujours « prévue » alors que son heure de fin est passée. Personne ne l'a démarrée (le
 * démarrage n'est plus possible après la fin), ni annulée, ni reportée : l'enseignant n'a pas fait cours. État
 * calculé, jamais stocké - il apparaît tout seul à l'heure de fin, sans tâche planifiée ni migration.
 */
export function estNonAssuree(seance: { statut: string; date: string; heureFin: string }, maintenant: Date = new Date()): boolean {
  return seance.statut === "prevue" && finDeSeance(seance).getTime() <= maintenant.getTime();
}

export function nomComplet(u: { nom: string; prenom: string }): string {
  return `${u.prenom} ${u.nom}`;
}

export function datesDesSeances(jour: string, dateDebutSemestre: string, dateFinSemestre: string): string[] {
  const indexCible = JOUR_VERS_INDEX_JS[jour];
  if (indexCible === undefined) return [];

  const [aD, mD, jD] = dateDebutSemestre.split("-").map(Number);
  const [aF, mF, jF] = dateFinSemestre.split("-").map(Number);
  const debut = new Date(aD, mD - 1, jD);
  const fin = new Date(aF, mF - 1, jF);
  if (debut > fin) return [];

  // Avance jusqu'au premier jour cible à partir du début du semestre.
  const decalage = (indexCible - debut.getDay() + 7) % 7;
  const dates: string[] = [];
  const courant = new Date(debut);
  courant.setDate(courant.getDate() + decalage);
  while (courant <= fin) {
    const y = courant.getFullYear();
    const m = String(courant.getMonth() + 1).padStart(2, "0");
    const d = String(courant.getDate()).padStart(2, "0");
    dates.push(`${y}-${m}-${d}`);
    courant.setDate(courant.getDate() + 7);
  }
  return dates;
}

/** Numéro LMD du 1er semestre de chaque niveau (le 2e est `+1`) : L1→S1/S2, L2→S3/S4, L3→S5/S6, M1→S7/S8,
 * M2→S9/S10 - reproduit `lib/lmd.ts` côté web. */
const BASE_SEMESTRE_LMD: Partial<Record<Niveau, number>> = { L1: 1, L2: 3, L3: 5, M1: 7, M2: 9 };

export function numeroSemestreLmd(niveau: Niveau, ordre: 1 | 2): number | null {
  const base = BASE_SEMESTRE_LMD[niveau];
  return base === undefined ? null : base + (ordre - 1);
}

/** Une UE classée dans un semestre LMD (ex. S5) ne se place que dans une classe dont le semestre courant porte ce
 * numéro (L3 au 1er semestre du calendrier licence). UE non classée : toujours acceptée. */
export function ueCompatibleAvecClasse(semestreUe: number | null | undefined, niveau: Niveau, ordre: 1 | 2): boolean {
  if (semestreUe == null) return true;
  const n = numeroSemestreLmd(niveau, ordre);
  return n === null || n === semestreUe;
}

/** Une session d'examens/rattrapage/résultats déclarée « semestres impairs » ou « pairs » (comme au
 * CFI-CIRAS) ne concerne QUE les classes dont le numéro LMD a cette parité (les événements `null`, ex.
 * congé, s'appliquent à tout le monde). */
export function pariteSemestreLmd(niveau: Niveau, ordre: 1 | 2): PariteSemestre | null {
  const n = numeroSemestreLmd(niveau, ordre);
  return n === null ? null : n % 2 === 1 ? "impairs" : "pairs";
}

/** Bornes de validité facultatives d'un créneau dans son semestre (`null` : sans limite de ce côté). */
export type Validite = { valableDu?: string | null; valableAu?: string | null };

/** Le créneau produit-il des séances à cette date ? */
export function dansValidite(v: Validite, date: string): boolean {
  return (!v.valableDu || v.valableDu <= date) && (!v.valableAu || date <= v.valableAu);
}

/** Durée d'une séance en heures (« 08:00 » → « 10:30 » = 2,5). */
export function dureeEnHeures(heureDebut: string, heureFin: string): number {
  const minutes = (h: string) => {
    const [hh, mm] = h.split(":").map(Number);
    return hh * 60 + mm;
  };
  return Math.max(0, minutes(heureFin) - minutes(heureDebut)) / 60;
}

/**
 * Une séance « compte » dans le volume horaire tant qu'elle aura lieu ou a eu lieu : à venir, en cours ou
 * effectuée. Une séance annulée, reportée (sa remplaçante compte à sa place) ou non assurée ne consomme rien.
 */
export function compteDansLeVolume(seance: { statut: string; date: string; heureFin: string }, maintenant: Date = new Date()): boolean {
  return (seance.statut === "prevue" || seance.statut === "en_cours" || seance.statut === "effectuee") && !estNonAssuree(seance, maintenant);
}

/**
 * Garde, dans l'ordre chronologique, les séances candidates d'une ECUE pour une classe jusqu'à atteindre son
 * volume horaire : on en ajoute tant que les heures déjà planifiées n'atteignent pas le volume. La dernière
 * séance retenue peut donc le compléter en le dépassant de moins d'une séance ; au-delà, rien n'est généré.
 */
export function plafonnerAuVolume<T extends { date: string; heureDebut: string; heureFin: string }>(candidates: T[], heuresDejaPlanifiees: number, volumeHoraire: number): T[] {
  const triees = [...candidates].sort((a, b) => (a.date === b.date ? a.heureDebut.localeCompare(b.heureDebut) : a.date.localeCompare(b.date)));
  const retenues: T[] = [];
  let cumul = heuresDejaPlanifiees;
  for (const c of triees) {
    if (cumul >= volumeHoraire) break;
    retenues.push(c);
    cumul += dureeEnHeures(c.heureDebut, c.heureFin);
  }
  return retenues;
}

/** Deux créneaux du même semestre ne se gênent que si leurs périodes de validité se recouvrent. */
export function validitesSeRecouvrent(a: Validite, b: Validite): boolean {
  return (!a.valableAu || !b.valableDu || b.valableDu <= a.valableAu) && (!b.valableAu || !a.valableDu || a.valableDu <= b.valableAu);
}
