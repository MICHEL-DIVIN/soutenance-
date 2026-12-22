import { MigrationInterface, QueryRunner } from "typeorm";

/**
 * UE et ECUE (remarque du directeur de mémoire du 20 déc. 2026) : une UE regroupe un ou plusieurs ECUE (RG3).
 * Les ECUE restent dans la table `ues` (nom technique d'origine) et reçoivent `uniteId`, facultatif pour les
 * ECUE déjà saisis, qui restent à ranger. Une UE qui a encore des ECUE ne se supprime pas (RESTRICT).
 */
export class UniteEnseignement1791763200000 implements MigrationInterface {
  name = "UniteEnseignement1791763200000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`CREATE TABLE "unites_enseignement" ("id" text NOT NULL, "nom" text NOT NULL, "code" text NOT NULL, "departementId" text NOT NULL, CONSTRAINT "CHK_unites_enseignement_nom" CHECK (btrim("nom") <> ''), CONSTRAINT "PK_89c6992016c2af558d50ce5a8b2" PRIMARY KEY ("id"))`);
    await queryRunner.query(`CREATE UNIQUE INDEX "IDX_a4444daa086abd85348581cc0e" ON "unites_enseignement" ("code") `);
    await queryRunner.query(`CREATE INDEX "IDX_d9fa038ce675e121064b42b5c3" ON "unites_enseignement" ("departementId") `);
    await queryRunner.query(`CREATE UNIQUE INDEX "UQ_unites_enseignement_nom" ON "unites_enseignement" (lower(btrim("nom")))`);
    await queryRunner.query(`ALTER TABLE "ues" ADD "uniteId" text`);
    await queryRunner.query(`CREATE INDEX "IDX_42d55eda942cd880fcf187549c" ON "ues" ("uniteId") `);
    await queryRunner.query(`ALTER TABLE "unites_enseignement" ADD CONSTRAINT "FK_d9fa038ce675e121064b42b5c36" FOREIGN KEY ("departementId") REFERENCES "departements"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`);
    await queryRunner.query(`ALTER TABLE "ues" ADD CONSTRAINT "FK_42d55eda942cd880fcf187549c3" FOREIGN KEY ("uniteId") REFERENCES "unites_enseignement"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "ues" DROP CONSTRAINT "FK_42d55eda942cd880fcf187549c3"`);
    await queryRunner.query(`ALTER TABLE "unites_enseignement" DROP CONSTRAINT "FK_d9fa038ce675e121064b42b5c36"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_42d55eda942cd880fcf187549c"`);
    await queryRunner.query(`ALTER TABLE "ues" DROP COLUMN "uniteId"`);
    await queryRunner.query(`DROP INDEX "public"."UQ_unites_enseignement_nom"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_d9fa038ce675e121064b42b5c3"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_a4444daa086abd85348581cc0e"`);
    await queryRunner.query(`DROP TABLE "unites_enseignement"`);
  }
}
