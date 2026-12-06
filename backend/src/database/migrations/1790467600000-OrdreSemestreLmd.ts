import { MigrationInterface, QueryRunner } from "typeorm";

/**
 * CU10 - ajoute `semestres.ordre` (1er/2e semestre de l'année) : sert à dériver le numéro LMD par niveau
 * (S1/S2 pour L1, S7/S8 pour M1…) côté web, distinct du `libelle` saisi librement. Colonne non nullable dès la
 * création : les lignes existantes sont rétro-remplies dans la même migration (ordre 1 = date de début la plus
 * ancienne au sein de l'année, ordre 2 = l'autre), donc `up` ne peut jamais laisser une ligne sans valeur.
 */
export class OrdreSemestreLmd1790467600000 implements MigrationInterface {
  name = "OrdreSemestreLmd1790467600000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "semestres" ADD COLUMN "ordre" smallint`);
    await queryRunner.query(`
      UPDATE "semestres" s
      SET "ordre" = rang.rang
      FROM (
        SELECT id, ROW_NUMBER() OVER (PARTITION BY "anneeId" ORDER BY "dateDebut" ASC) AS rang
        FROM "semestres"
      ) rang
      WHERE s.id = rang.id
    `);
    // Une année avec plus de deux semestres existants (ne devrait pas arriver dans ce schéma) verrait un rang > 2 :
    // on le ramène à 2 plutôt que de violer la contrainte, une correction manuelle du libellé reste possible ensuite.
    await queryRunner.query(`UPDATE "semestres" SET "ordre" = 2 WHERE "ordre" > 2`);
    await queryRunner.query(`ALTER TABLE "semestres" ALTER COLUMN "ordre" SET NOT NULL`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "semestres" DROP COLUMN "ordre"`);
  }
}
