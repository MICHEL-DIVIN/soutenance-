import { In, type EntityManager } from "typeorm";
import { SemestreAnneeEntity } from "../entities/semestre-annee.entity.js";
import { SemestreEntity } from "../entities/semestre.entity.js";
import { EmploiDuTempsEntity } from "../entities/emploi-du-temps.entity.js";
import { ordreNiveauDuSemestre } from "../regles.js";

/**
 * Le créneau ne porte pas de semestre : ses semestres sont ceux de l'UE de son ECUE (une UE peut se dérouler sur
 * plusieurs semestres de son parcours) qui sont du niveau de la classe, et les dates de chacun pour l'année de l'UE
 * sont dans `semestres_annees`. Outils partagés par les services de planification pour retrouver ces périodes.
 */

/** Relations à charger sur un créneau pour connaître son année et ses semestres. */
export const RELATIONS_PERIODE_CRENEAU = { ue: { unite: { semestres: { semestre: true } } }, classe: { niveau: true } } as const;

export const cleSemestreAnnee = (anneeId: string, semestreId: string) => `${anneeId}|${semestreId}`;

/** Semestres de l'UE d'un créneau qui sont du niveau de sa classe (créneau chargé avec `RELATIONS_PERIODE_CRENEAU`). */
export function semestresDuCreneau(c: EmploiDuTempsEntity): SemestreEntity[] {
  const ordre = c.classe?.niveau?.ordre;
  return (c.ue.unite.semestres ?? [])
    .map((us) => us.semestre)
    .filter((s) => ordre === undefined || ordreNiveauDuSemestre(s.numero) === ordre)
    .sort((a, b) => a.numero - b.numero);
}

/** Clés (année, semestre) d'un créneau chargé avec `RELATIONS_PERIODE_CRENEAU`. */
export function clesDuCreneau(c: EmploiDuTempsEntity): string[] {
  return semestresDuCreneau(c).map((s) => cleSemestreAnnee(c.ue.unite.anneeId, s.id));
}

/** Semestres datés d'un créneau, parmi ceux de `periodes` (indexés par `cleSemestreAnnee`). */
export function periodesDuCreneau(c: EmploiDuTempsEntity, periodes: Map<string, SemestreAnneeEntity>): SemestreAnneeEntity[] {
  return clesDuCreneau(c)
    .map((k) => periodes.get(k))
    .filter((p): p is SemestreAnneeEntity => p !== undefined);
}

/** Semestres datés des années demandées (toutes si `anneeIds` est absent), indexés par (année, semestre). */
export async function semestresAnneeParCle(manager: EntityManager, anneeIds?: string[]): Promise<Map<string, SemestreAnneeEntity>> {
  if (anneeIds && anneeIds.length === 0) return new Map();
  const lignes = await manager.getRepository(SemestreAnneeEntity).find({ where: anneeIds ? { anneeId: In([...new Set(anneeIds)]) } : {} });
  return new Map(lignes.map((s) => [cleSemestreAnnee(s.anneeId, s.semestreId), s]));
}

/** Semestres de tous les parcours, indexés par identifiant. */
export async function catalogueSemestres(manager: EntityManager): Promise<Map<string, SemestreEntity>> {
  return new Map((await manager.getRepository(SemestreEntity).find()).map((s) => [s.id, s]));
}

/** Vue d'un semestre d'année, telle que la renvoie l'API (`annees[].semestres[]` du référentiel). */
export function semestreAnneeVue(s: SemestreAnneeEntity, catalogue: Map<string, SemestreEntity>) {
  const semestre = catalogue.get(s.semestreId);
  return {
    id: s.id,
    anneeId: s.anneeId,
    semestreId: s.semestreId,
    numero: semestre?.numero ?? null,
    parcoursId: semestre?.parcoursId ?? null,
    dateDebut: s.dateDebut,
    dateFin: s.dateFin,
  };
}

/** Créneaux dont l'ECUE appartient à une UE de cette année qui se déroule dans ce semestre, pour une classe du niveau
 * de ce semestre (S5 se suit en Licence 3). */
export function creneauxDuSemestreAnnee(manager: EntityManager, anneeId: string, semestreId: string, statut?: EmploiDuTempsEntity["statut"]) {
  const qb = manager
    .getRepository(EmploiDuTempsEntity)
    .createQueryBuilder("edt")
    .innerJoin("edt.ue", "ue")
    .innerJoin("ue.unite", "unite")
    .innerJoin("edt.classe", "cl")
    .innerJoin("cl.niveau", "niv")
    .where("unite.anneeId = :anneeId", { anneeId })
    .andWhere(`EXISTS (SELECT 1 FROM "unites_enseignement_semestres" us WHERE us."uniteId" = unite.id AND us."semestreId" = :semestreId)`, { semestreId })
    .andWhere(`niv.ordre = (SELECT (sm."numero" + 1) / 2 FROM "semestres" sm WHERE sm."id" = :semestreId)`, { semestreId });
  if (statut) qb.andWhere("edt.statut = :statut", { statut });
  return qb;
}

/** Verrou consultatif des écritures de créneaux : une année et un jour (licence et master se croisent dans l'année). */
export const cleVerrouCreneaux = (anneeId: string, jour: string) => `creneaux|${anneeId}|${jour}`;
