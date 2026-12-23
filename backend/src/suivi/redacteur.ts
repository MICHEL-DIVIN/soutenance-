import type { EntityManager } from "typeorm";

/**
 * Le rédacteur d'une fiche est un mandat (bureaux_de_classe), pas un étudiant : l'étudiant est celui du mandat
 * (`bureaux_de_classe.etudiantId`). Aides pour les autres modules (avis push, notifications, compteurs) qui cherchaient `redacteurId`
 * = id de l'étudiant.
 */

/** L'étudiant élu derrière un mandat, ou `null`. */
export async function etudiantDuMandat(manager: EntityManager, mandatId: string): Promise<string | null> {
  const lignes: { etudiantId: string }[] = await manager.query(
    `SELECT b."etudiantId" AS "etudiantId" FROM "bureaux_de_classe" b WHERE b."id" = $1`,
    [mandatId],
  );
  return lignes[0]?.etudiantId ?? null;
}

/** Condition SQL « la fiche (alias `f`) a été rédigée par l'étudiant `:etudiantId` », quel que soit son mandat. */
export const CONDITION_REDACTEUR_SQL = `f."redacteurId" IN (SELECT b."id" FROM "bureaux_de_classe" b WHERE b."etudiantId" = :etudiantId)`;
