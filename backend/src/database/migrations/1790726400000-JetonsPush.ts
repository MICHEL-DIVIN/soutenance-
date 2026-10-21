import { MigrationInterface, QueryRunner } from "typeorm";

/**
 * Notifications push (Expo Push) : jetons des téléphones, enregistrés par l'application mobile à la connexion.
 *
 * Chaque jeton est rattaché à la session qui l'a enregistré (cascade) : déconnexion, changement de mot de passe,
 * suspension ou expiration de la session le suppriment, un téléphone déconnecté ne reçoit plus rien. Table vide
 * à la création, sans effet sur les données existantes.
 */
export class JetonsPush1790726400000 implements MigrationInterface {
  name = "JetonsPush1790726400000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`CREATE TYPE "public"."plateforme_push" AS ENUM('android', 'ios')`);
    await queryRunner.query(
      `CREATE TABLE "jetons_push" ("id" text NOT NULL, "jeton" text NOT NULL, "utilisateurId" text NOT NULL, "sessionId" text NOT NULL, "plateforme" "public"."plateforme_push" NOT NULL, "creeLe" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "vuLe" TIMESTAMP WITH TIME ZONE NOT NULL, CONSTRAINT "PK_ad9ddb2cfde71cb5dab3004a1d7" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(`CREATE UNIQUE INDEX "UQ_jetons_push_jeton" ON "jetons_push" ("jeton")`);
    await queryRunner.query(`CREATE INDEX "IDX_jetons_push_utilisateur" ON "jetons_push" ("utilisateurId")`);
    await queryRunner.query(`CREATE INDEX "IDX_jetons_push_session" ON "jetons_push" ("sessionId")`);
    await queryRunner.query(
      `ALTER TABLE "jetons_push" ADD CONSTRAINT "FK_jetons_push_utilisateur" FOREIGN KEY ("utilisateurId") REFERENCES "utilisateurs"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "jetons_push" ADD CONSTRAINT "FK_jetons_push_session" FOREIGN KEY ("sessionId") REFERENCES "sessions"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "jetons_push" DROP CONSTRAINT "FK_jetons_push_session"`);
    await queryRunner.query(`ALTER TABLE "jetons_push" DROP CONSTRAINT "FK_jetons_push_utilisateur"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_jetons_push_session"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_jetons_push_utilisateur"`);
    await queryRunner.query(`DROP INDEX "public"."UQ_jetons_push_jeton"`);
    await queryRunner.query(`DROP TABLE "jetons_push"`);
    await queryRunner.query(`DROP TYPE "public"."plateforme_push"`);
  }
}
