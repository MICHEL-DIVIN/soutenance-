import type { EntityManager } from "typeorm";
import { BureauDeClasseEntity, ROLE_BUREAU, type RoleBureau } from "./entities/bureau-de-classe.entity.js";

/**
 * Lecture du bureau de classe, réutilisable hors du module Dossier (fiches de cours, pointage, notifications,
 * profil de session) sans injecter `BureauService` : il suffit d'un `EntityManager` (`dataSource.manager`,
 * `repository.manager` ou celui d'une transaction).
 *
 * Le mandat est rattaché à l'inscription de l'élu : « classe » et « année » se lisent donc dans l'inscription.
 * Règle « en exercice » : pour un (classe, année, rôle), le titulaire est l'élu de l'élection la plus récente
 * (`dateElection` la plus grande) ; une nouvelle élection supersède la précédente, rien n'est jamais supprimé.
 */

/** Mandat en exercice d'un rôle donné pour une classe et une année, ou `null` si personne n'a été élu. La
 * relation `inscription` est chargée (elle donne `inscription.etudiantId`). */
export async function titulaireEnExercice(manager: EntityManager, classeId: string, anneeId: string, role: RoleBureau): Promise<BureauDeClasseEntity | null> {
  return manager
    .getRepository(BureauDeClasseEntity)
    .createQueryBuilder("b")
    .innerJoinAndSelect("b.inscription", "i")
    .where('i."classeId" = :classeId AND i."anneeId" = :anneeId AND b."role" = :role', { classeId, anneeId, role })
    .orderBy('b."dateElection"', "DESC")
    .limit(1)
    .getOne();
}

/** Bureau en exercice d'une classe pour une année : au plus un délégué et un sous-délégué. */
export async function bureauEnExercice(manager: EntityManager, classeId: string, anneeId: string): Promise<BureauDeClasseEntity[]> {
  const titulaires = await Promise.all(ROLE_BUREAU.map((role) => titulaireEnExercice(manager, classeId, anneeId, role)));
  return titulaires.filter((b): b is BureauDeClasseEntity => b !== null);
}

/**
 * Mandat en exercice que l'étudiant détient dans cette classe pour cette année (délégué prioritaire sur
 * sous-délégué, un étudiant ne cumulant de toute façon pas les deux), ou `null`. C'est ce mandat qui rédige une
 * fiche de cours : `fiches_de_cours.redacteurId` = `mandat.id`.
 */
export async function mandatActif(manager: EntityManager, etudiantId: string, classeId: string, anneeId: string): Promise<BureauDeClasseEntity | null> {
  const bureau = await bureauEnExercice(manager, classeId, anneeId);
  return bureau.find((b) => b.inscription.etudiantId === etudiantId) ?? null;
}
