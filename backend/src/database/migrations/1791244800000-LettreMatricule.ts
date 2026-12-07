import { MigrationInterface, QueryRunner } from "typeorm";

/**
 * Matricule au format de la carte d'étudiant (« 24LC05 », « 25RT45 ») : chaque classe porte le code de deux
 * lettres qui identifie la filière dans le matricule (LA, LC, AP, RT…). Facultatif : tant qu'il manque, la classe
 * ne peut pas recevoir de nouvel étudiant sans matricule de carte. Les matricules déjà attribués ne changent pas
 * (ils servent d'identifiant de connexion).
 */
export class LettreMatricule1791244800000 implements MigrationInterface {
  name = "LettreMatricule1791244800000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "classes" ADD "codeMatricule" text`);
    await queryRunner.query(`ALTER TABLE "classes" ADD CONSTRAINT "CHK_classes_code_matricule" CHECK ("codeMatricule" IS NULL OR "codeMatricule" ~ '^[A-Z]{2}$')`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "classes" DROP CONSTRAINT "CHK_classes_code_matricule"`);
    await queryRunner.query(`ALTER TABLE "classes" DROP COLUMN "codeMatricule"`);
  }
}
