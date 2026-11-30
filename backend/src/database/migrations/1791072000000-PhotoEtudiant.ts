import { MigrationInterface, QueryRunner } from "typeorm";

/** Photo d'identité de l'étudiant, déposée par la Scolarité : seul le chemin du fichier (chiffré) est en base. */
export class PhotoEtudiant1791072000000 implements MigrationInterface {
  name = "PhotoEtudiant1791072000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "utilisateurs" ADD "photoChemin" text`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "utilisateurs" DROP COLUMN "photoChemin"`);
  }
}
