import { In, type EntityManager } from "typeorm";
import { SemestreAnneeEntity } from "../entities/semestre-annee.entity.js";
import { SemestreEntity } from "../entities/semestre.entity.js";
import { EmploiDuTempsEntity } from "../entities/emploi-du-temps.entity.js";

/**
 * Le créneau ne porte pas de semestre : son semestre est celui de l'UE de son ECUE (une UE n'a qu'un semestre), son
 * année celle de sa classe de l'année, et les dates de ce semestre pour cette année sont dans `semestres_annees`.
 * Outils partagés par les services de planification pour retrouver cette période.
 */

/** Relations à charger sur un créneau pour connaître son année, son semestre et sa salle. */
export const RELATIONS_PERIODE_CRENEAU = { ue: { unite: true }, classeAnnee: { classe: true, salle: true } } as const;

export const cleSemestreAnnee = (anneeId: string, semestreId: string) => `${anneeId}|${semestreId}`;

/** Année d'un créneau (celle de sa classe de l'année). */
export const anneeDuCreneau = (c: EmploiDuTempsEntity): string => c.classeAnnee.anneeId;

/** Clé (année, semestre) d'un créneau chargé avec `RELATIONS_PERIODE_CRENEAU`. */
export function clesDuCreneau(c: EmploiDuTempsEntity): string[] {
  return [cleSemestreAnnee(anneeDuCreneau(c), c.ue.unite.semestreId)];
}

/** Semestre daté d'un créneau (zéro ou un élément), parmi `periodes` (indexées par `cleSemestreAnnee`). */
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

/** Semestres du catalogue, indexés par identifiant. */
export async function catalogueSemestres(manager: EntityManager): Promise<Map<string, SemestreEntity>> {
  return new Map((await manager.getRepository(SemestreEntity).find()).map((s) => [s.id, s]));
}

/** Clé de regroupement des semestres pour l'ordre impair/pair (même filière, même cycle, même parcours). */
export const groupeDuSemestre = (s: Pick<SemestreEntity, "filiereId" | "cycleId" | "parcoursId">) => `${s.filiereId}|${s.cycleId}|${s.parcoursId ?? ""}`;

/** Vue d'un semestre d'année, telle que la renvoie l'API (`annees[].semestres[]` du référentiel). */
export function semestreAnneeVue(s: SemestreAnneeEntity, catalogue: Map<string, SemestreEntity>) {
  const semestre = catalogue.get(s.semestreId);
  return {
    id: s.id,
    anneeId: s.anneeId,
    semestreId: s.semestreId,
    numero: semestre?.numero ?? null,
    code: semestre?.code ?? null,
    parcoursId: semestre?.parcoursId ?? null,
    filiereId: semestre?.filiereId ?? null,
    niveauId: semestre?.niveauId ?? null,
    dateDebut: s.dateDebut,
    dateFin: s.dateFin,
    ouvert: s.ouvert,
  };
}

/** Créneaux dont l'ECUE appartient à une UE de ce semestre, pour une classe de cette année. */
export function creneauxDuSemestreAnnee(manager: EntityManager, anneeId: string, semestreId: string, statut?: EmploiDuTempsEntity["statut"]) {
  const qb = manager
    .getRepository(EmploiDuTempsEntity)
    .createQueryBuilder("edt")
    .innerJoin("edt.ue", "ue")
    .innerJoin("ue.unite", "unite")
    .innerJoin("edt.classeAnnee", "ca")
    .where("unite.semestreId = :semestreId", { semestreId })
    .andWhere("ca.anneeId = :anneeId", { anneeId });
  if (statut) qb.andWhere("edt.statut = :statut", { statut });
  return qb;
}

/** Verrou consultatif des écritures de créneaux : une année et un jour (licence et master se croisent dans l'année). */
export const cleVerrouCreneaux = (anneeId: string, jour: string) => `creneaux|${anneeId}|${jour}`;
