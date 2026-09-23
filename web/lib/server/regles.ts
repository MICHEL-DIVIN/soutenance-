import type { EmploiDuTemps, Presence, Seance, Semestre } from "@/lib/domain";
import { ajouterJours, dateHeure, heureHM, jourDeLaSemaine } from "@/lib/dates";
import type { Base } from "./db";
import { nouvelId } from "./securite";

export const DUREE_VALIDITE_QR_MS = 30_000;

export function anneeCourante(base: Base, aujourdhui: string) {
  return (
    base.annees.find((a) => a.dateDebut <= aujourdhui && aujourdhui <= a.dateFin) ??
    [...base.annees].sort((a, b) => b.dateDebut.localeCompare(a.dateDebut))[0] ??
    null
  );
}

export function semestreCourant(base: Base, aujourdhui: string): Semestre | null {
  const annee = anneeCourante(base, aujourdhui);
  const semestres = base.semestres.filter((s) => s.anneeId === annee?.id).sort((a, b) => a.dateDebut.localeCompare(b.dateDebut));
  return semestres.find((s) => s.dateDebut <= aujourdhui && aujourdhui <= s.dateFin) ?? semestres.find((s) => s.dateDebut > aujourdhui) ?? semestres.at(-1) ?? null;
}

export function creneauDe(base: Base, seance: Seance): EmploiDuTemps {
  const edt = base.emploisDuTemps.find((e) => e.id === seance.emploiDuTempsId);
  if (!edt) throw new Error(`Créneau introuvable pour la séance ${seance.id}`);
  return edt;
}

/** Celui qui assure la séance : le remplaçant désigné (CU13) sinon le titulaire du créneau. */
export function enseignantDeSeance(base: Base, seance: Seance): string {
  return seance.remplacantId ?? creneauDe(base, seance).enseignantId;
}

export function salleDeSeance(base: Base, seance: Seance): string {
  return seance.salleId ?? creneauDe(base, seance).salleId;
}

export function anneeDeSeance(base: Base, seance: Seance): string | null {
  const semestre = base.semestres.find((s) => s.id === creneauDe(base, seance).semestreId);
  return semestre?.anneeId ?? null;
}

/** Étudiants inscrits (inscription en cours de validité) dans la classe d'une séance. */
export function inscritsDeSeance(base: Base, seance: Seance): string[] {
  const edt = creneauDe(base, seance);
  const anneeId = anneeDeSeance(base, seance);
  return base.inscriptions
    .filter((i) => i.classeId === edt.classeId && i.anneeId === anneeId && (i.statut === "actif" || i.statut === "redoublant"))
    .map((i) => i.etudiantId);
}

export function classeActuelle(base: Base, etudiantId: string, aujourdhui: string): string | null {
  const annee = anneeCourante(base, aujourdhui);
  const inscription = base.inscriptions.find(
    (i) => i.etudiantId === etudiantId && i.anneeId === annee?.id && (i.statut === "actif" || i.statut === "redoublant")
  );
  return inscription?.classeId ?? null;
}

/** Titulaires en exercice : pour chaque poste (classe, année, rôle), la dernière élection fait foi. */
export function mandatsEnExercice(base: Base, anneeId: string | undefined) {
  const derniers = new Map<string, Base["bureaux"][number]>();
  for (const mandat of base.bureaux.filter((b) => b.anneeId === anneeId)) {
    const poste = `${mandat.classeId}:${mandat.role}`;
    const actuel = derniers.get(poste);
    if (!actuel || mandat.dateElection >= actuel.dateElection) derniers.set(poste, mandat);
  }
  return [...derniers.values()];
}

export function mandatActif(base: Base, etudiantId: string, aujourdhui: string) {
  const annee = anneeCourante(base, aujourdhui);
  const classeId = classeActuelle(base, etudiantId, aujourdhui);
  return mandatsEnExercice(base, annee?.id).find((m) => m.etudiantId === etudiantId && m.classeId === classeId) ?? null;
}

/** CU11 étape 5 : une séance « prévue » par occurrence hebdomadaire du créneau publié. */
export function genererSeances(base: Base, edt: EmploiDuTemps, apres?: string): number {
  const semestre = base.semestres.find((s) => s.id === edt.semestreId);
  if (!semestre) return 0;
  let date = semestre.dateDebut;
  let crees = 0;
  while (date <= semestre.dateFin) {
    if (jourDeLaSemaine(date) === edt.jour && (!apres || date > apres)) {
      const existe = base.seances.some((s) => s.emploiDuTempsId === edt.id && s.date === date && s.reportDeId === null);
      if (!existe) {
        base.seances.push({
          id: nouvelId("sea"),
          emploiDuTempsId: edt.id,
          date,
          heureDebut: edt.heureDebut,
          heureFin: edt.heureFin,
          statut: "prevue",
          horodatageDemarrage: null,
          horodatageCloture: null,
          codeQRCourant: null,
          qrGenereA: null,
          remplacantId: null,
          salleId: null,
          reportDeId: null,
        });
        crees++;
      }
    }
    date = ajouterJours(date, 1);
  }
  return crees;
}

/** CU19 / CU28 : une Presence « absent » (mode automatique) par inscrit non pointé. */
export function materialiserAbsences(base: Base, seance: Seance, maintenant: Date): Presence[] {
  const dejaPointes = new Set(base.presences.filter((p) => p.seanceId === seance.id).map((p) => p.etudiantId));
  const creees: Presence[] = [];
  for (const etudiantId of inscritsDeSeance(base, seance)) {
    if (dejaPointes.has(etudiantId)) continue;
    const presence: Presence = {
      id: nouvelId("pre"),
      seanceId: seance.id,
      etudiantId,
      statut: "absent",
      heureValidation: heureHM(maintenant),
      modeValidation: "automatique",
      sansTelephone: false,
      motifJustificatif: null,
      fichierJustificatif: null,
      dateValidationJustificatif: null,
      statutValidationJustificatif: null,
    };
    base.presences.push(presence);
    creees.push(presence);
  }
  return creees;
}

export function finDeSeance(seance: Seance): Date {
  return dateHeure(seance.date, seance.heureFin);
}

export function debutDeSeance(seance: Seance): Date {
  return dateHeure(seance.date, seance.heureDebut);
}

export function libelleSeance(base: Base, seance: Seance): string {
  const edt = creneauDe(base, seance);
  const ue = base.ues.find((u) => u.id === edt.ueId);
  return `${ue?.code ?? ""} ${ue?.nom ?? ""}`.trim();
}
