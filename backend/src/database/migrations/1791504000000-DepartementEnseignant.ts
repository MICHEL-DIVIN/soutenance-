import { MigrationInterface, QueryRunner } from "typeorm";

/**
 * Un enseignant appartient à un département (ex. Mathématiques) et chaque département peut avoir un chef, choisi
 * parmi ses enseignants. Information seulement : aucun droit en plus. Les deux liens sont facultatifs et
 * repassent à vide si le département ou le compte disparaît. Noms de contraintes : ceux que calcule TypeORM.
 */
export class DepartementEnseignant1791504000000 implements MigrationInterface {
  name = "DepartementEnseignant1791504000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "utilisateurs" ADD "departementId" text`);
    await queryRunner.query(`ALTER TABLE "utilisateurs" ADD CONSTRAINT "FK_0b1103c78bfc7cccd3858ee2f32" FOREIGN KEY ("departementId") REFERENCES "departements"("id") ON DELETE SET NULL ON UPDATE NO ACTION`);
    await queryRunner.query(`ALTER TABLE "departements" ADD "chefId" text`);
    await queryRunner.query(`ALTER TABLE "departements" ADD CONSTRAINT "FK_be0126386c0bdc0a1365efeb841" FOREIGN KEY ("chefId") REFERENCES "utilisateurs"("id") ON DELETE SET NULL ON UPDATE NO ACTION`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "departements" DROP CONSTRAINT "FK_be0126386c0bdc0a1365efeb841"`);
    await queryRunner.query(`ALTER TABLE "departements" DROP COLUMN "chefId"`);
    await queryRunner.query(`ALTER TABLE "utilisateurs" DROP CONSTRAINT "FK_0b1103c78bfc7cccd3858ee2f32"`);
    await queryRunner.query(`ALTER TABLE "utilisateurs" DROP COLUMN "departementId"`);
  }
}
