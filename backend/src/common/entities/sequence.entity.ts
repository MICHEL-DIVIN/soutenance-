import { Column, Entity, PrimaryColumn } from "typeorm";

/**
 * Compteurs atomiques (matricule étudiant par année, numéro d'enseignant global...). Remplace la génération
 * « max existant + 1 » de `lib/server/modules/comptes.ts`, sûre uniquement parce que le datastore JSON
 * sérialisait toutes les écritures dans un seul processus Node. Sous Postgres, l'incrément doit être atomique :
 *
 *   UPDATE sequences SET value = value + 1 WHERE key = $1 RETURNING value
 *
 * exécuté dans la même transaction que l'insertion qui consomme la valeur (voir `SequenceService`).
 */
@Entity({ name: "sequences" })
export class SequenceEntity {
  @PrimaryColumn("text")
  key!: string;

  @Column("integer", { default: 0 })
  value!: number;
}
