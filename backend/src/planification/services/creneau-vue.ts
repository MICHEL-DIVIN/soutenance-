import type { EmploiDuTempsEntity } from "../entities/emploi-du-temps.entity.js";
import { nomComplet } from "../regles.js";

/** Relations qu'un `EmploiDuTempsEntity` doit porter avant d'être passé à `creneauVue`. */
export const RELATIONS_CRENEAU_VUE = { ue: true, classe: true, salle: true, enseignant: true } as const;

/** Porte `creneauVue` de `lib/server/vues.ts` - fonction pure, les relations sont déjà chargées. */
export function creneauVue(edt: EmploiDuTempsEntity) {
  return {
    id: edt.id,
    jour: edt.jour,
    heureDebut: edt.heureDebut,
    heureFin: edt.heureFin,
    statut: edt.statut,
    ueId: edt.ueId,
    enseignantId: edt.enseignantId,
    classeId: edt.classeId,
    salleId: edt.salleId,
    semestreId: edt.semestreId,
    valableDu: edt.valableDu ?? null,
    valableAu: edt.valableAu ?? null,
    ue: { id: edt.ue.id, code: edt.ue.code, nom: edt.ue.nom },
    classe: { id: edt.classe.id, nom: edt.classe.nom },
    salle: { id: edt.salle.id, nom: edt.salle.nom, capacite: edt.salle.capacite },
    enseignant: { id: edt.enseignant.id, nom: nomComplet(edt.enseignant) },
  };
}
