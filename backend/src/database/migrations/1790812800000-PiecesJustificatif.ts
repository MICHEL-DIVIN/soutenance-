import { MigrationInterface, QueryRunner } from "typeorm";

/**
 * Plusieurs pièces par justificatif d'absence. Le champ unique `presences.fichierJustificatif` est remplacé par la
 * table `pieces_justificatif` ; chaque fichier déjà déposé devient la pièce n° 0 de sa présence (même clé de
 * stockage : rien n'est déplacé, les anciens fichiers restent lisibles). `down` refait le chemin inverse en
 * gardant la pièce n° 0 - les pièces supplémentaires, par nature sans équivalent dans l'ancien modèle, sont perdues.
 */
export class PiecesJustificatif1790812800000 implements MigrationInterface {
  name = "PiecesJustificatif1790812800000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE "pieces_justificatif" ("id" text NOT NULL, "presenceId" text NOT NULL, "chemin" text NOT NULL, "ordre" integer NOT NULL, "creeLe" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_pieces_justificatif" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(`CREATE INDEX "IDX_pieces_justificatif_presence" ON "pieces_justificatif" ("presenceId")`);
    await queryRunner.query(`CREATE UNIQUE INDEX "UQ_pieces_justificatif_ordre" ON "pieces_justificatif" ("presenceId", "ordre")`);
    await queryRunner.query(
      `ALTER TABLE "pieces_justificatif" ADD CONSTRAINT "FK_pieces_justificatif_presence" FOREIGN KEY ("presenceId") REFERENCES "presences"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `INSERT INTO "pieces_justificatif" ("id", "presenceId", "chemin", "ordre") SELECT 'pie_' || substr(md5("id" || random()::text), 1, 12), "id", "fichierJustificatif", 0 FROM "presences" WHERE "fichierJustificatif" IS NOT NULL`,
    );
    await queryRunner.query(`ALTER TABLE "presences" DROP COLUMN "fichierJustificatif"`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "presences" ADD "fichierJustificatif" text`);
    await queryRunner.query(
      `UPDATE "presences" p SET "fichierJustificatif" = piece."chemin" FROM "pieces_justificatif" piece WHERE piece."presenceId" = p."id" AND piece."ordre" = 0`,
    );
    await queryRunner.query(`ALTER TABLE "pieces_justificatif" DROP CONSTRAINT "FK_pieces_justificatif_presence"`);
    await queryRunner.query(`DROP INDEX "public"."UQ_pieces_justificatif_ordre"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_pieces_justificatif_presence"`);
    await queryRunner.query(`DROP TABLE "pieces_justificatif"`);
  }
}
