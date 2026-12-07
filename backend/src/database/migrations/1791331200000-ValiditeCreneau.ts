import { MigrationInterface, QueryRunner } from "typeorm";

/**
 * Changement d'enseignant en cours de semestre ou d'année : un créneau publié n'est plus modifié (ses séances passées
 * gardent l'enseignant qui les a faites). On le borne (`valableAu`) et un nouveau créneau, avec le nouvel enseignant,
 * prend le relais (`valableDu`). Les deux bornes sont facultatives : sans elles, le créneau couvre tout son semestre,
 * comme avant.
 */
export class ValiditeCreneau1791331200000 implements MigrationInterface {
  name = "ValiditeCreneau1791331200000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "emplois_du_temps" ADD "valableDu" date`);
    await queryRunner.query(`ALTER TABLE "emplois_du_temps" ADD "valableAu" date`);
    await queryRunner.query(`ALTER TABLE "emplois_du_temps" ADD CONSTRAINT "CHK_creneaux_validite" CHECK ("valableDu" IS NULL OR "valableAu" IS NULL OR "valableAu" >= "valableDu")`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "emplois_du_temps" DROP CONSTRAINT "CHK_creneaux_validite"`);
    await queryRunner.query(`ALTER TABLE "emplois_du_temps" DROP COLUMN "valableAu"`);
    await queryRunner.query(`ALTER TABLE "emplois_du_temps" DROP COLUMN "valableDu"`);
  }
}
