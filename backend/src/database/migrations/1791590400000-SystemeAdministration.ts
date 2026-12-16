import { MigrationInterface, QueryRunner } from "typeorm";

/**
 * Super administrateur, gestion du système (CU44 à CU48) :
 *   - `journal_actions` : journal des actions sensibles, protégé par un déclencheur qui refuse toute modification
 *     ou suppression ligne à ligne (RG41) ;
 *   - `parametres` : réglages de la plateforme qui remplacent ceux de la configuration du serveur (RG42) ;
 *   - `annees_academiques.archiveeLe/archiveePar` : une année terminée et archivée ne se modifie plus (RG44).
 */
export class SystemeAdministration1791590400000 implements MigrationInterface {
  name = "SystemeAdministration1791590400000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE "journal_actions" ("id" text NOT NULL, "date" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "auteurId" text, "auteur" text NOT NULL, "action" text NOT NULL, "cible" text, "details" text, CONSTRAINT "PK_journal_actions" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(`CREATE INDEX "IDX_journal_actions_date" ON "journal_actions" ("date") `);
    await queryRunner.query(`CREATE INDEX "IDX_journal_actions_action" ON "journal_actions" ("action") `);
    await queryRunner.query(
      `CREATE FUNCTION "journal_actions_immuable"() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'Le journal des actions ne se modifie pas et ne s''efface pas.'; END $$`,
    );
    await queryRunner.query(`CREATE TRIGGER "TRG_journal_actions_immuable" BEFORE UPDATE OR DELETE ON "journal_actions" FOR EACH ROW EXECUTE FUNCTION "journal_actions_immuable"()`);

    await queryRunner.query(
      `CREATE TABLE "parametres" ("cle" text NOT NULL, "valeur" text NOT NULL, "modifieLe" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "modifiePar" text, CONSTRAINT "PK_parametres" PRIMARY KEY ("cle"))`,
    );

    await queryRunner.query(`ALTER TABLE "annees_academiques" ADD "archiveeLe" TIMESTAMP WITH TIME ZONE`);
    await queryRunner.query(`ALTER TABLE "annees_academiques" ADD "archiveePar" text`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "annees_academiques" DROP COLUMN "archiveePar"`);
    await queryRunner.query(`ALTER TABLE "annees_academiques" DROP COLUMN "archiveeLe"`);
    await queryRunner.query(`DROP TABLE "parametres"`);
    await queryRunner.query(`DROP TRIGGER "TRG_journal_actions_immuable" ON "journal_actions"`);
    await queryRunner.query(`DROP FUNCTION "journal_actions_immuable"()`);
    await queryRunner.query(`DROP INDEX "IDX_journal_actions_action"`);
    await queryRunner.query(`DROP INDEX "IDX_journal_actions_date"`);
    await queryRunner.query(`DROP TABLE "journal_actions"`);
  }
}
