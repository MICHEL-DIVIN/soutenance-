import type { EntityManager } from "typeorm";
import { BureauDeClasseEntity, ROLE_BUREAU, type RoleBureau } from "./entities/bureau-de-classe.entity.js";

/**
 * Lecture du bureau de classe, réutilisable hors du module Dossier (fiches de cours, pointage, notifications,
 * profil de session) sans injecter `BureauService` : il suffit d'un `EntityManager` (`dataSource.manager`,
 * `repository.manager` ou celui d'une transaction).
 *
 * Le mandat désigne l'étudiant élu et la classe de l'année (`classeAnneeId`, qui porte la classe ET l'année).
 * Règle « en exercice » : pour une (classe de l'année, rôle), le titulaire est l'élu de l'élection la plus récente
 * (`dateElection` la plus grande) ; une nouvelle élection supersède la précédente, rien n'est jamais supprimé.
 */

/** Mandats (alias `b`) avec leur classe de l'année (alias `ca`, chargée sur `b.classeAnnee`, avec sa classe `cl` et
 * son année `a`). */
export function requeteMandats(manager: EntityManager) {
  return manager
    .getRepository(BureauDeClasseEntity)
    .createQueryBuilder("b")
    .innerJoinAndSelect("b.classeAnnee", "ca")
    .innerJoinAndSelect("ca.classe", "cl")
    .innerJoinAndSelect("ca.annee", "a");
}

/** Mandat en exercice d'un rôle donné pour une classe de l'année, ou `null` si personne n'a été élu. */
export async function titulaireEnExercice(manager: EntityManager, classeAnneeId: string, role: RoleBureau): Promise<BureauDeClasseEntity | null> {
  return requeteMandats(manager)
    .where('b."classeAnneeId" = :classeAnneeId AND b."role" = :role', { classeAnneeId, role })
    .orderBy('b."dateElection"', "DESC")
    .limit(1)
    .getOne();
}

/** Bureau en exercice d'une classe de l'année : au plus un délégué et un sous-délégué. */
export async function bureauEnExercice(manager: EntityManager, classeAnneeId: string): Promise<BureauDeClasseEntity[]> {
  const titulaires = await Promise.all(ROLE_BUREAU.map((role) => titulaireEnExercice(manager, classeAnneeId, role)));
  return titulaires.filter((b): b is BureauDeClasseEntity => b !== null);
}

/**
 * Mandat en exercice que l'étudiant détient dans cette classe de l'année (délégué prioritaire sur sous-délégué, un
 * étudiant ne cumulant de toute façon pas les deux), ou `null`. C'est ce mandat qui rédige une fiche de cours :
 * `fiches_de_cours.redacteurId` = `mandat.id`.
 */
export async function mandatActif(manager: EntityManager, etudiantId: string, classeAnneeId: string): Promise<BureauDeClasseEntity | null> {
  const bureau = await bureauEnExercice(manager, classeAnneeId);
  return bureau.find((b) => b.etudiantId === etudiantId) ?? null;
}
