import { MigrationInterface, QueryRunner } from "typeorm";

/** CU13, CU19 : regroupe les SMS parents en un seul récap/jour au-delà de la 1ʳᵉ absence - voir
 * `PointageService.notifierAbsenceParent`. Les lignes déjà en base sont considérées comme déjà notifiées
 * (elles l'ont été, sous l'ancien envoi-par-clôture) : seules les nouvelles absences suivent la nouvelle règle. */
export class RecapitulatifAbsencesParents1790467400000 implements MigrationInterface {
  name = "RecapitulatifAbsencesParents1790467400000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "presences" ADD "parentNotifie" boolean NOT NULL DEFAULT false`);
    await queryRunner.query(`UPDATE "presences" SET "parentNotifie" = true WHERE "statut" IN ('absent', 'absent_justifie')`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "presences" DROP COLUMN "parentNotifie"`);
  }
}
