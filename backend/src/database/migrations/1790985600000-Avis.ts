import { MigrationInterface, QueryRunner } from "typeorm";

/**
 * Historique des avis (notifications) de chaque personne, avec leur état de lecture : le compteur de non-lus
 * retombe une fois l'avis lu, et un avis automatique (rappel de séance) n'est envoyé qu'une fois. Table vide à la
 * création, sans effet sur les données existantes.
 */
export class Avis1790985600000 implements MigrationInterface {
  name = "Avis1790985600000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE "avis" ("id" text NOT NULL, "utilisateurId" text NOT NULL, "type" text NOT NULL, "titre" text NOT NULL, "corps" text NOT NULL, "lien" text NOT NULL, "cle" text, "creeLe" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "luLe" TIMESTAMP WITH TIME ZONE, CONSTRAINT "PK_avis_id" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(`CREATE UNIQUE INDEX "UQ_avis_utilisateur_cle" ON "avis" ("utilisateurId", "cle") WHERE "cle" IS NOT NULL`);
    await queryRunner.query(`CREATE INDEX "IDX_avis_utilisateur_date" ON "avis" ("utilisateurId", "creeLe")`);
    await queryRunner.query(
      `ALTER TABLE "avis" ADD CONSTRAINT "FK_avis_utilisateur" FOREIGN KEY ("utilisateurId") REFERENCES "utilisateurs"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "avis" DROP CONSTRAINT "FK_avis_utilisateur"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_avis_utilisateur_date"`);
    await queryRunner.query(`DROP INDEX "public"."UQ_avis_utilisateur_cle"`);
    await queryRunner.query(`DROP TABLE "avis"`);
  }
}
