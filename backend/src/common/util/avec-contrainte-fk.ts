import { ConflitException } from "../exceptions/domain-exception.js";

/** Codes d'erreur Postgres traduits en refus métier (voir aussi le filet de sécurité de `HttpExceptionFilter`). */
export const CODE_PG = {
  cleEtrangere: "23503",
  /** `ON DELETE RESTRICT` : signalé en `23001` à partir de PostgreSQL 18 (avant, `23503` comme les autres). */
  restriction: "23001",
  unicite: "23505",
  verification: "23514",
  exclusion: "23P01",
} as const;

export function codePostgres(erreur: unknown): string | undefined {
  if (!erreur || typeof erreur !== "object") return undefined;
  const code = (erreur as { code?: unknown; driverError?: { code?: unknown } }).code ?? (erreur as { driverError?: { code?: unknown } }).driverError?.code;
  return typeof code === "string" ? code : undefined;
}

/**
 * Exécute une écriture et traduit une violation de clé étrangère (`23503`, ligne encore référencée) ou
 * d'unicité (`23505`, doublon) en `ConflitException` (409), pour ne pas exposer un message SQL au client ni
 * répondre 500 : c'est la contrainte de la base qui tranche, y compris entre deux requêtes simultanées que
 * les contrôles applicatifs, faits juste avant, n'auraient pas pu départager.
 */
export async function avecContrainteFk<T>(action: () => Promise<T>, messageConflit: string): Promise<T> {
  try {
    return await action();
  } catch (erreur) {
    const code = codePostgres(erreur);
    if (code === CODE_PG.cleEtrangere || code === CODE_PG.restriction || code === CODE_PG.unicite || code === CODE_PG.exclusion) throw new ConflitException(messageConflit);
    throw erreur;
  }
}
