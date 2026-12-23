import type { EntityManager } from "typeorm";

/**
 * Le rédacteur d'une fiche est un mandat (bureaux_de_classe), pas un étudiant : l'étudiant se lit dans l'inscription
 * du mandat. Aides pour les autres modules (avis push, notifications, compteurs) qui cherchaient `redacteurId`
 * = id de l'étudiant.
 */

/** L'étudiant élu derrière un mandat, ou `null`. */
export async function etudiantDuMandat(manager: EntityManager, mandatId: string): Promise<string | null> {
  const lignes: { etudiantId: string }[] = await manager.query(
    `SELECT i."etudiantId" AS "etudiantId" FROM "bureaux_de_classe" b JOIN "inscriptions" i ON i."id" = b."inscriptionId" WHERE b."id" = $1`,
    [mandatId],
  );
  return lignes[0]?.etudiantId ?? null;
}

/** Condition SQL « la fiche (alias `f`) a été rédigée par l'étudiant `:etudiantId` », quel que soit son mandat. */
export const CONDITION_REDACTEUR_SQL = `f."redacteurId" IN (SELECT b."id" FROM "bureaux_de_classe" b JOIN "inscriptions" i ON i."id" = b."inscriptionId" WHERE i."etudiantId" = :etudiantId)`;
