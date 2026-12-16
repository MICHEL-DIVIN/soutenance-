import type { EntityManager } from "typeorm";
import { ConflitException } from "../common/exceptions/domain-exception.js";

/**
 * RG44 : une année archivée ne se modifie plus. Appelé avant toute écriture qui touche une année précise
 * (l'année elle-même, son calendrier, ses semestres, les inscriptions et les bureaux de classe).
 */
export async function exigerAnneeOuverte(manager: EntityManager, anneeId: string | null | undefined): Promise<void> {
  if (!anneeId) return;
  const [ligne] = (await manager.query(`SELECT "libelle", "archiveeLe" FROM "annees_academiques" WHERE "id" = $1`, [anneeId])) as { libelle: string; archiveeLe: Date | null }[];
  if (ligne?.archiveeLe) throw new ConflitException(`L'année ${ligne.libelle} est archivée : elle ne se modifie plus.`);
}
