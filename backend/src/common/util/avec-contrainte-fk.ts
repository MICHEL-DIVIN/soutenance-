import { ConflitException } from "../exceptions/domain-exception.js";

/**
 * Les suppressions référentielles (ex. un département encore référencé par une classe) sont bloquées par une
 * vraie contrainte FK `ON DELETE RESTRICT` côté Postgres — ce que le fichier JSON ne pouvait garantir que par
 * des vérifications manuelles éparpillées dans chaque module. Ce garde-fou traduit juste l'erreur Postgres
 * brute (code `23503`) en `ConflitException` (409), pour ne pas exposer un message SQL au client.
 */
export async function avecContrainteFk<T>(action: () => Promise<T>, messageConflit: string): Promise<T> {
  try {
    return await action();
  } catch (erreur) {
    if (erreur && typeof erreur === "object" && "code" in erreur && (erreur as { code?: unknown }).code === "23503") {
      throw new ConflitException(messageConflit);
    }
    throw erreur;
  }
}
