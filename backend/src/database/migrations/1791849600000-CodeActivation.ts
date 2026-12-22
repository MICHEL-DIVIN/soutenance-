import { MigrationInterface, QueryRunner } from "typeorm";

/**
 * Le matricule seul ne suffit plus pour activer un compte étudiant. Sans date de naissance au dossier,
 * l'étudiant saisit un code d'activation remis par la scolarité, rangé avec les autres codes (objet `activation`).
 */
export class CodeActivation1791849600000 implements MigrationInterface {
  name = "CodeActivation1791849600000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TYPE "public"."objet_code" ADD VALUE IF NOT EXISTS 'activation'`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DELETE FROM "codes_verification" WHERE "objet" = 'activation'`);
    await queryRunner.query(`ALTER TYPE "public"."objet_code" RENAME TO "objet_code_old"`);
    await queryRunner.query(`CREATE TYPE "public"."objet_code" AS ENUM('reinitialisation', 'telephone')`);
    await queryRunner.query(`ALTER TABLE "codes_verification" ALTER COLUMN "objet" TYPE "public"."objet_code" USING "objet"::"text"::"public"."objet_code"`);
    await queryRunner.query(`DROP TYPE "public"."objet_code_old"`);
  }
}
