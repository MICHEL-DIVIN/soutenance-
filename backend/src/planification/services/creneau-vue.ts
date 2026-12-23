import type { EmploiDuTempsEntity } from "../entities/emploi-du-temps.entity.js";
import { nomComplet } from "../regles.js";

/** Relations qu'un `EmploiDuTempsEntity` doit porter avant d'être passé à `creneauVue` (l'UE de l'ECUE donne le
 * semestre, la classe de l'année donne l'année, la classe et la salle). */
export const RELATIONS_CRENEAU_VUE = { ue: { unite: true }, classeAnnee: { classe: true, salle: true }, enseignant: true } as const;

/** Vue d'un créneau - fonction pure, les relations sont déjà chargées. `classeId` et `anneeId` se lisent dans la
 * classe de l'année (`classeAnneeId`), `semestreId` dans l'UE de l'ECUE (`semestreIds` : le même, en liste, pour les
 * clients d'avant). */
export function creneauVue(edt: EmploiDuTempsEntity) {
  const ca = edt.classeAnnee;
  const salle = ca.salle;
  const semestreId = edt.ue.unite?.semestreId ?? null;
  return {
    id: edt.id,
    jour: edt.jour,
    heureDebut: edt.heureDebut,
    heureFin: edt.heureFin,
    statut: edt.statut,
    ueId: edt.ueId,
    enseignantId: edt.enseignantId,
    classeAnneeId: edt.classeAnneeId,
    classeId: ca.classeId,
    salleId: ca.salleId,
    anneeId: ca.anneeId,
    semestreId,
    semestreIds: semestreId ? [semestreId] : [],
    valableDu: edt.valableDu ?? null,
    valableAu: edt.valableAu ?? null,
    ue: { id: edt.ue.id, code: edt.ue.code, nom: edt.ue.nom, uniteId: edt.ue.uniteId },
    classe: { id: ca.classeId, nom: ca.libelle, classeAnneeId: ca.id },
    salle: salle ? { id: salle.id, nom: salle.nom, capacite: salle.capacite } : null,
    enseignant: { id: edt.enseignant.id, nom: nomComplet(edt.enseignant) },
  };
}
