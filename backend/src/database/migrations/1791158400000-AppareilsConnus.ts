import { MigrationInterface, QueryRunner } from "typeorm";

/** Appareils déjà utilisés par chaque compte, pour l'alerte de connexion depuis un nouvel appareil. */
export class AppareilsConnus1791158400000 implements MigrationInterface {
  name = "AppareilsConnus1791158400000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`CREATE TABLE "appareils_connus" (
      "id" text NOT NULL,
      "utilisateurId" text NOT NULL,
      "empreinte" text NOT NULL,
      "description" text NOT NULL,
      "premiereConnexion" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
      "derniereConnexion" TIMESTAMP WITH TIME ZONE NOT NULL,
      CONSTRAINT "PK_appareils_connus" PRIMARY KEY ("id")
    )`);
    await queryRunner.query(`CREATE INDEX "IDX_appareils_connus_utilisateur" ON "appareils_connus" ("utilisateurId")`);
    await queryRunner.query(`CREATE UNIQUE INDEX "UQ_appareils_connus_utilisateur_empreinte" ON "appareils_connus" ("utilisateurId", "empreinte")`);
    await queryRunner.query(
      `ALTER TABLE "appareils_connus" ADD CONSTRAINT "FK_appareils_connus_utilisateur" FOREIGN KEY ("utilisateurId") REFERENCES "utilisateurs"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "appareils_connus"`);
  }
}
