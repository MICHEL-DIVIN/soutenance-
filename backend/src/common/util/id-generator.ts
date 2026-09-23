import { randomBytes } from "node:crypto";

/**
 * Reproduit le format d'identifiant actuel (`lib/server/securite.ts::nouvelId`) : `prefixe_hex12`, ex.
 * `usr_a1b2c3d4e5f6`. On garde ce format généré côté application (plutôt qu'un uuid/serial Postgres) pour ne
 * rien changer côté clients ou dans les tests qui pourraient s'appuyer sur la forme des identifiants.
 */
export function genererId(prefixe: string): string {
  return `${prefixe}_${randomBytes(6).toString("hex")}`;
}
