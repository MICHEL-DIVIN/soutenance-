import { MigrationInterface, QueryRunner } from "typeorm";

/**
 * Comme à l'école, chaque UE appartient à un semestre de la maquette LMD : S1…S6 en licence, S7…S10 en master.
 * Colonne facultative (UE pas encore classée, doctorat). Reprise des données : une UE déjà placée dans
 * l'emploi du temps reçoit le numéro déduit de ses créneaux (niveau de la classe + 1er/2e semestre du cycle),
 * seulement si tous ses créneaux donnent le même numéro ; sinon elle reste à classer à la main.
 */
export class SemestreUe1791417600000 implements MigrationInterface {
  name = "SemestreUe1791417600000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "ues" ADD "semestreLmd" smallint`);
    await queryRunner.query(`ALTER TABLE "ues" ADD CONSTRAINT "CHK_ues_semestre_lmd" CHECK ("semestreLmd" IS NULL OR "semestreLmd" BETWEEN 1 AND 10)`);
    await queryRunner.query(`
      UPDATE "ues" u SET "semestreLmd" = x.n
      FROM (
        SELECT t."ueId", MIN(t.n) AS n
        FROM (
          SELECT e."ueId",
                 (CASE c."niveau" WHEN 'L1' THEN 1 WHEN 'L2' THEN 3 WHEN 'L3' THEN 5 WHEN 'M1' THEN 7 WHEN 'M2' THEN 9 END) + s."ordre" - 1 AS n
          FROM "emplois_du_temps" e
          JOIN "classes" c ON c."id" = e."classeId"
          JOIN "semestres" s ON s."id" = e."semestreId"
        ) t
        WHERE t.n IS NOT NULL
        GROUP BY t."ueId"
        HAVING COUNT(DISTINCT t.n) = 1
      ) x
      WHERE u."id" = x."ueId"
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "ues" DROP CONSTRAINT "CHK_ues_semestre_lmd"`);
    await queryRunner.query(`ALTER TABLE "ues" DROP COLUMN "semestreLmd"`);
  }
}
