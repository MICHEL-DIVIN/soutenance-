import { MigrationInterface, QueryRunner } from "typeorm";

/**
 * CU10 — à CIRAS, toutes les licences (L1/L2/L3) démarrent au même moment mais les masters ont leur
 * propre rentrée : ajoute `semestres.cycle` (« licence »/« master ») pour permettre deux calendriers de
 * semestre distincts par année, plutôt qu'un seul partagé par tous les niveaux.
 *
 * Rétrocompatibilité volontaire : chaque semestre existant est basculé en cycle `licence` (comportement
 * identique à avant cette migration — les créneaux des classes de master continuent de pointer dessus tels
 * quels). Cette migration n'invente PAS de nouveau semestre « master » avec des dates devinées : c'est à la
 * Direction de créer, via l'interface, le vrai calendrier master (dates de rentrée réelles) puis de réaffecter
 * les créneaux concernés — voir `direction/structure` (semestres) et `direction/emploi-du-temps` (créneaux).
 */
export class CycleSemestreLicenceMaster1790467700000 implements MigrationInterface {
  name = "CycleSemestreLicenceMaster1790467700000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`CREATE TYPE "public"."cycle" AS ENUM('licence', 'master')`);
    await queryRunner.query(`ALTER TABLE "semestres" ADD COLUMN "cycle" "public"."cycle"`);
    await queryRunner.query(`UPDATE "semestres" SET "cycle" = 'licence'`);
    await queryRunner.query(`ALTER TABLE "semestres" ALTER COLUMN "cycle" SET NOT NULL`);
    await queryRunner.query(`CREATE UNIQUE INDEX "IDX_semestres_annee_cycle_ordre" ON "semestres" ("anneeId", "cycle", "ordre")`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX "public"."IDX_semestres_annee_cycle_ordre"`);
    await queryRunner.query(`ALTER TABLE "semestres" DROP COLUMN "cycle"`);
    await queryRunner.query(`DROP TYPE "public"."cycle"`);
  }
}
