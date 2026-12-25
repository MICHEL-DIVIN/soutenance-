import { MigrationInterface, QueryRunner } from "typeorm";

/**
 * Sous-contenus notionnels : association réflexive « contient » de ContenuNotionnel (mémoire, figure 5.2 et
 * modèle relationnel : `contenu_notionnel(..., #contenu_parent_id, ...)`). Colonne facultative `contenuParentId`,
 * vide pour un contenu de premier niveau ; supprimer un contenu supprime ses sous-contenus. Les contenus existants
 * restent de premier niveau : aucune donnée n'est modifiée.
 */
export class SousContenusNotionnels1792281600000 implements MigrationInterface {
  name = "SousContenusNotionnels1792281600000";

  public async up(q: QueryRunner): Promise<void> {
    await q.query(`ALTER TABLE "contenus_notionnels" ADD "contenuParentId" text`);
    await q.query(
      `ALTER TABLE "contenus_notionnels" ADD CONSTRAINT "FK_contenus_notionnels_parent" FOREIGN KEY ("contenuParentId") REFERENCES "contenus_notionnels"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await q.query(`CREATE INDEX "IDX_contenus_notionnels_parent" ON "contenus_notionnels" ("contenuParentId")`);
    await q.query(`ALTER TABLE "contenus_notionnels" ADD CONSTRAINT "CHK_contenus_notionnels_parent" CHECK ("contenuParentId" IS NULL OR "contenuParentId" <> "id")`);
  }

  public async down(q: QueryRunner): Promise<void> {
    await q.query(`ALTER TABLE "contenus_notionnels" DROP CONSTRAINT "CHK_contenus_notionnels_parent"`);
    await q.query(`DROP INDEX "public"."IDX_contenus_notionnels_parent"`);
    await q.query(`ALTER TABLE "contenus_notionnels" DROP CONSTRAINT "FK_contenus_notionnels_parent"`);
    await q.query(`ALTER TABLE "contenus_notionnels" DROP COLUMN "contenuParentId"`);
  }
}
