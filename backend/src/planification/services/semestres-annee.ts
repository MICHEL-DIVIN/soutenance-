import { In, type EntityManager } from "typeorm";
import { SemestreAnneeEntity } from "../entities/semestre-annee.entity.js";
import { SemestreEntity } from "../entities/semestre.entity.js";
import { EmploiDuTempsEntity } from "../entities/emploi-du-temps.entity.js";

/**
 * Le créneau ne porte pas de semestre : il se lit dans l'UE de son ECUE (`ue.unite.anneeId`, `ue.unite.semestreId`),
 * et les dates de ce semestre pour cette année sont dans `semestres_annees`. Outils partagés par les services de
 * planification pour retrouver cette période.
 */

/** Relations à charger sur un créneau pour connaître son année et son semestre. */
export const RELATIONS_PERIODE_CRENEAU = { ue: { unite: true } } as const;

export const cleSemestreAnnee = (anneeId: string, semestreId: string) => `${anneeId}|${semestreId}`;

/** Clé (année, semestre) d'un créneau chargé avec `RELATIONS_PERIODE_CRENEAU`. */
export function cleDuCreneau(c: EmploiDuTempsEntity): string {
  return cleSemestreAnnee(c.ue.unite.anneeId, c.ue.unite.semestreId);
}

/** Semestres datés des années demandées (toutes si `anneeIds` est absent), indexés par (année, semestre). */
export async function semestresAnneeParCle(manager: EntityManager, anneeIds?: string[]): Promise<Map<string, SemestreAnneeEntity>> {
  if (anneeIds && anneeIds.length === 0) return new Map();
  const lignes = await manager.getRepository(SemestreAnneeEntity).find({ where: anneeIds ? { anneeId: In([...new Set(anneeIds)]) } : {} });
  return new Map(lignes.map((s) => [cleSemestreAnnee(s.anneeId, s.semestreId), s]));
}

/** Catalogue des semestres (S1 à S10), indexé par identifiant. */
export async function catalogueSemestres(manager: EntityManager): Promise<Map<string, SemestreEntity>> {
  return new Map((await manager.getRepository(SemestreEntity).find()).map((s) => [s.id, s]));
}

/** Vue d'un semestre d'année, telle que la renvoie l'API (`annees[].semestres[]` du référentiel). */
export function semestreAnneeVue(s: SemestreAnneeEntity, catalogue: Map<string, SemestreEntity>) {
  return { id: s.id, anneeId: s.anneeId, semestreId: s.semestreId, numero: catalogue.get(s.semestreId)?.numero ?? null, dateDebut: s.dateDebut, dateFin: s.dateFin };
}

/** Créneaux dont l'ECUE appartient à une UE de cette année et de ce semestre. */
export function creneauxDuSemestreAnnee(manager: EntityManager, anneeId: string, semestreId: string, statut?: EmploiDuTempsEntity["statut"]) {
  const qb = manager
    .getRepository(EmploiDuTempsEntity)
    .createQueryBuilder("edt")
    .innerJoin("edt.ue", "ue")
    .innerJoin("ue.unite", "unite")
    .where("unite.anneeId = :anneeId", { anneeId })
    .andWhere("unite.semestreId = :semestreId", { semestreId });
  if (statut) qb.andWhere("edt.statut = :statut", { statut });
  return qb;
}

/** Verrou consultatif des écritures de créneaux : une année et un jour (licence et master se croisent dans l'année). */
export const cleVerrouCreneaux = (anneeId: string, jour: string) => `creneaux|${anneeId}|${jour}`;
