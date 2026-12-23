/** Porte `anneeCourante`/`semestreCourant` de `lib/server/regles.ts` - logique pure, aucune dépendance DB. */

import type { TypeSemestre } from "./entities/enums.js";

type Periode = { id: string; dateDebut: string; dateFin: string };

function dansIntervalle<T extends Periode>(periodes: T[], maintenant: string): T | undefined {
  return periodes.find((p) => p.dateDebut <= maintenant && maintenant <= p.dateFin);
}

/** Année courante : celle marquée « en cours » ; à défaut, d'après les dates (voir `periodeCourante`). */
export function anneeCourante<T extends Periode & { enCours?: boolean }>(annees: T[], maintenant: string): T | null {
  return annees.find((a) => a.enCours) ?? periodeCourante(annees, maintenant);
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
 * démarrage n'est plus possible après la fin), ni annulée : l'enseignant n'a pas fait cours. État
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

// ---------------------------------------------------------------------------------------------------------
// Structure LMD : niveaux, semestres, parcours, classes, UE
// ---------------------------------------------------------------------------------------------------------

/** Rang du niveau d'un semestre du catalogue : S1/S2 → 1 (Licence 1), S3/S4 → 2… S9/S10 → 5 (Master 2). */
export function ordreNiveauDuSemestre(numero: number): number {
  return Math.ceil(numero / 2);
}

/** Type d'un semestre selon son numéro : impair (S1, S3…) ou pair (S2, S4…). */
export function typeDuSemestre(numero: number): TypeSemestre {
  return numero % 2 === 1 ? "impair" : "pair";
}

/** Classe et UE réduites à ce que les règles de cohérence lisent : filière, cycle, niveau, parcours (ceux de la
 * classe sont facultatifs). */
type ClasseLmd = { nom: string; filiereId: string | null; cycleId: string | null; niveauId: string | null; parcoursId: string | null };
type UniteLmd = { code: string; filiereId: string; cycleId: string; niveauId: string; parcoursId: string | null };

/**
 * Un ECUE ne se programme que pour une classe compatible avec son UE : même filière, même cycle et même niveau quand la
 * classe les précise, et, si l'UE est propre à un parcours, une classe de ce parcours (une UE de S5 se suit en
 * Licence 3). Renvoie la raison du refus, ou `null` si la classe peut suivre l'ECUE.
 */
export function incoherenceClasseUe(
  classe: ClasseLmd,
  unite: UniteLmd,
  nomEcue: string,
  libelles: { niveauClasse?: string | null; niveauUe?: string | null; parcoursUe?: string | null } = {},
): string | null {
  if (unite.parcoursId && classe.parcoursId !== unite.parcoursId) {
    return `« ${nomEcue} » appartient à l'UE ${unite.code}${libelles.parcoursUe ? ` du parcours « ${libelles.parcoursUe} »` : ""} : la classe ${classe.nom} suit un autre parcours.`;
  }
  if (classe.filiereId && classe.filiereId !== unite.filiereId) return `« ${nomEcue} » appartient à l'UE ${unite.code} d'une autre filière que la classe ${classe.nom}.`;
  if (classe.cycleId && classe.cycleId !== unite.cycleId) return `« ${nomEcue} » appartient à l'UE ${unite.code} d'un autre cycle que la classe ${classe.nom}.`;
  if (classe.niveauId && classe.niveauId !== unite.niveauId) {
    const ue = libelles.niveauUe ? ` se suit en ${libelles.niveauUe}` : " est d'un autre niveau";
    const cl = libelles.niveauClasse ? ` est en ${libelles.niveauClasse}` : " n'est pas à ce niveau";
    return `« ${nomEcue} »${ue} : la classe ${classe.nom}${cl}.`;
  }
  return null;
}

/** Deux périodes datées (`AAAA-MM-JJ`, bornes incluses) se recouvrent-elles ? */
export function periodesSeRecouvrent(a: { dateDebut: string; dateFin: string }, b: { dateDebut: string; dateFin: string }): boolean {
  return a.dateDebut <= b.dateFin && b.dateDebut <= a.dateFin;
}

/**
 * Semestres d'une même année : chacun tient dans l'année, un semestre n'y figure qu'une fois et, dans un même groupe
 * (même filière, même cycle, même parcours) et pour un même niveau, le semestre impair se termine avant le début du
 * pair (S1 avant S2). Les semestres de groupes ou de niveaux différents peuvent se chevaucher. Renvoie la première
 * incohérence, ou `null`.
 */
export function incoherenceSemestresAnnee(
  annee: { libelle: string; dateDebut: string; dateFin: string },
  semestres: { semestreId: string; numero: number; groupe?: string; dateDebut: string; dateFin: string }[],
): string | null {
  const vus = new Set<string>();
  for (const s of semestres) {
    if (s.dateFin < s.dateDebut) return `S${s.numero} : la date de fin ne peut pas précéder la date de début.`;
    if (s.dateDebut < annee.dateDebut || s.dateFin > annee.dateFin) {
      return `Le semestre S${s.numero} doit tenir dans l'année « ${annee.libelle} » (${annee.dateDebut} → ${annee.dateFin}).`;
    }
    if (vus.has(s.semestreId)) return `Le semestre S${s.numero} figure deux fois dans l'année « ${annee.libelle} ».`;
    vus.add(s.semestreId);
  }
  for (const impair of semestres.filter((s) => s.numero % 2 === 1)) {
    const pair = semestres.find((s) => s.numero === impair.numero + 1 && s.groupe === impair.groupe);
    if (pair && impair.dateFin >= pair.dateDebut) {
      return `Le semestre S${impair.numero} doit se terminer avant le début du S${pair.numero} (${pair.dateDebut}).`;
    }
  }
  return null;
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
 * effectuée. Une séance annulée ou non assurée ne consomme rien.
 */
export function compteDansLeVolume(seance: { statut: string; date: string; heureFin: string }, maintenant: Date = new Date()): boolean {
  return (seance.statut === "prevue" || seance.statut === "en_cours" || seance.statut === "effectuee") && !estNonAssuree(seance, maintenant);
}

/**
 * Heures déjà consommées sur le volume horaire, pour l'année académique publiée seulement : une séance datée hors
 * des bornes de l'année (année précédente, données reprises de l'ancien modèle) ne consomme rien du volume de
 * cette année. Sans cette borne, le volume paraîtrait déjà atteint et la publication ne créerait aucune séance.
 */
export function heuresConsommeesDansLAnnee(
  seances: { statut: string; date: string; heureDebut: string; heureFin: string }[],
  annee: { dateDebut: string; dateFin: string },
  maintenant: Date = new Date(),
): number {
  return seances
    .filter((s) => annee.dateDebut <= s.date && s.date <= annee.dateFin && compteDansLeVolume(s, maintenant))
    .reduce((t, s) => t + dureeEnHeures(s.heureDebut, s.heureFin), 0);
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
