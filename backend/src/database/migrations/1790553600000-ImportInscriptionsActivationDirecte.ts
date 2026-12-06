import { MigrationInterface, QueryRunner } from "typeorm";

/**
 * CU9 (import de la liste de la secrétaire) + CU24 (activation par matricule seul) :
 * - `contact` devient facultatif : un étudiant peut être inscrit sans téléphone (il le complète plus tard) ;
 * - `appareilDecrit` / `activeLe` : quel téléphone a activé le compte, et quand - ce que la Scolarité consulte si
 *   un étudiant signale que quelqu'un d'autre a activé son compte.
 */
export class ImportInscriptionsActivationDirecte1790553600000 implements MigrationInterface {
  name = "ImportInscriptionsActivationDirecte1790553600000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "utilisateurs" ALTER COLUMN "contact" DROP NOT NULL`);
    await queryRunner.query(`ALTER TABLE "utilisateurs" ADD "appareilDecrit" text`);
    await queryRunner.query(`ALTER TABLE "utilisateurs" ADD "activeLe" TIMESTAMP WITH TIME ZONE`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "utilisateurs" DROP COLUMN "activeLe"`);
    await queryRunner.query(`ALTER TABLE "utilisateurs" DROP COLUMN "appareilDecrit"`);
    // Échoue volontairement s'il reste des comptes sans téléphone : à compléter avant de revenir en arrière.
    await queryRunner.query(`ALTER TABLE "utilisateurs" ALTER COLUMN "contact" SET NOT NULL`);
  }
}
