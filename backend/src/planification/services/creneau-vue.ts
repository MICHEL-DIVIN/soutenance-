import type { EmploiDuTempsEntity } from "../entities/emploi-du-temps.entity.js";
import { nomComplet } from "../regles.js";
import { semestresDuCreneau } from "./semestres-annee.js";

/** Relations qu'un `EmploiDuTempsEntity` doit porter avant d'être passé à `creneauVue` (l'UE de l'ECUE donne l'année
 * et les semestres du créneau, la classe donne sa salle et son niveau). */
export const RELATIONS_CRENEAU_VUE = { ue: { unite: { semestres: { semestre: true } } }, classe: { salle: true, niveau: true }, enseignant: true } as const;

/** Porte `creneauVue` de `lib/server/vues.ts` - fonction pure, les relations sont déjà chargées. `anneeId` et les
 * semestres se lisent dans l'UE de l'ECUE (ceux du niveau de la classe), la salle dans la classe : le créneau ne porte
 * ni semestre ni salle. `semestreId` est le premier de ces semestres (le seul, le plus souvent). */
export function creneauVue(edt: EmploiDuTempsEntity) {
  const semestres = edt.ue.unite?.semestres ? semestresDuCreneau(edt) : [];
  const salle = edt.classe.salle;
  return {
    id: edt.id,
    jour: edt.jour,
    heureDebut: edt.heureDebut,
    heureFin: edt.heureFin,
    statut: edt.statut,
    ueId: edt.ueId,
    enseignantId: edt.enseignantId,
    classeId: edt.classeId,
    salleId: edt.classe.salleId,
    anneeId: edt.ue.unite?.anneeId ?? null,
    semestreId: semestres[0]?.id ?? null,
    semestreIds: semestres.map((s) => s.id),
    valableDu: edt.valableDu ?? null,
    valableAu: edt.valableAu ?? null,
    ue: { id: edt.ue.id, code: edt.ue.code, nom: edt.ue.nom, uniteId: edt.ue.uniteId },
    classe: { id: edt.classe.id, nom: edt.classe.nom },
    salle: salle ? { id: salle.id, nom: salle.nom, capacite: salle.capacite } : null,
    enseignant: { id: edt.enseignant.id, nom: nomComplet(edt.enseignant) },
  };
}
