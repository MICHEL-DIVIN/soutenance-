import { Injectable } from "@nestjs/common";
import type { EntityManager } from "typeorm";

/**
 * Incrément atomique d'un compteur (matricule étudiant par année académique, numéro d'enseignant global...).
 * Doit toujours être appelé DANS la transaction qui consomme la valeur retournée (voir `ComptesService`),
 * sans quoi deux requêtes concurrentes pourraient lire la même valeur avant que l'une des deux ne la persiste -
 * exactement la race que le fichier JSON ne pouvait pas produire (écritures sérialisées dans un seul process).
 *
 * Un seul UPSERT atomique (`INSERT ... ON CONFLICT DO UPDATE ... RETURNING`) gère à la fois la création de la
 * clé et son incrément - Postgres garantit l'atomicité de la ligne entière, pas besoin d'un
 * `SELECT ... FOR UPDATE` séparé. En SQL brut (paramétré, jamais concaténé) : le query builder `orUpdate`
 * de TypeORM ne sait qu'écraser une colonne avec la valeur insérée (`EXCLUDED.value`), pas exprimer
 * `value = value + 1` sur conflit. (Une première version faisait l'inverse - INSERT ... ON CONFLICT DO
 * NOTHING puis, si `identifiers` était vide, un SELECT FOR UPDATE + save - mais `identifiers` reflète la clé
 * FOURNIE par l'appelant, pas les lignes réellement insérées, donc chaque appel concurrent croyait avoir
 * réussi son insertion : les 20 appels concurrents de `sequence.service.integration-spec.ts` renvoyaient
 * tous 1. Corrigé.)
 */
@Injectable()
export class SequenceService {
  /** `manager` doit venir d'un `QueryRunner`/`EntityManager` déjà dans une transaction. */
  async prochaineValeur(manager: EntityManager, cle: string): Promise<number> {
    const lignes = await manager.query<{ value: number }[]>(
      `INSERT INTO sequences (key, value) VALUES ($1, 1)
       ON CONFLICT (key) DO UPDATE SET value = sequences.value + 1
       RETURNING value`,
      [cle],
    );
    return lignes[0].value;
  }

  /** Porte le compteur à `valeur` au moins (jamais en arrière) : un numéro repris d'ailleurs - matricule d'une
   * carte déjà imprimée - ne sera jamais redonné par `prochaineValeur`. Même transaction que l'appelant. */
  async releverAuMoins(manager: EntityManager, cle: string, valeur: number): Promise<void> {
    await manager.query(
      `INSERT INTO sequences (key, value) VALUES ($1, $2)
       ON CONFLICT (key) DO UPDATE SET value = GREATEST(sequences.value, EXCLUDED.value)`,
      [cle, valeur],
    );
  }
}
