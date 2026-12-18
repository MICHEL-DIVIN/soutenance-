import { MigrationInterface, QueryRunner } from "typeorm";

/**
 * Limites de dépôt et de soumission :
 *   - `presences.nbDepotsJustificatif` : au plus trois justificatifs par absence (RG24) ; une absence qui en a déjà
 *     un compte pour un dépôt ;
 *   - `fiches_de_cours.nbSoumissions` : une fiche est soumise au plus trois fois (RG27) ; une fiche existante compte
 *     pour une soumission.
 */
export class LimitesJustificatifsFiches1791676800000 implements MigrationInterface {
  name = "LimitesJustificatifsFiches1791676800000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "presences" ADD "nbDepotsJustificatif" integer NOT NULL DEFAULT 0`);
    await queryRunner.query(`UPDATE "presences" SET "nbDepotsJustificatif" = 1 WHERE "statutValidationJustificatif" IS NOT NULL`);
    await queryRunner.query(`ALTER TABLE "fiches_de_cours" ADD "nbSoumissions" integer NOT NULL DEFAULT 0`);
    await queryRunner.query(`UPDATE "fiches_de_cours" SET "nbSoumissions" = 1`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "fiches_de_cours" DROP COLUMN "nbSoumissions"`);
    await queryRunner.query(`ALTER TABLE "presences" DROP COLUMN "nbDepotsJustificatif"`);
  }
}
