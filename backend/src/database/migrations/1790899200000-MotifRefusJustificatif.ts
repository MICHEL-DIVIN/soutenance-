import { MigrationInterface, QueryRunner } from "typeorm";

/** Motif du refus d'un justificatif, écrit par la Scolarité et montré à l'étudiant (chiffré, voir PresenceEntity). */
export class MotifRefusJustificatif1790899200000 implements MigrationInterface {
  name = "MotifRefusJustificatif1790899200000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "presences" ADD "motifRefusJustificatif" text`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "presences" DROP COLUMN "motifRefusJustificatif"`);
  }
}
