import { MigrationInterface, QueryRunner } from "typeorm";
import { chiffrer, dechiffrer } from "../../common/util/chiffrement.js";

type LigneMotif = { id: string; motifJustificatif: string | null };

/** Chiffre au repos les motifs de justificatifs déjà enregistrés dans `presences`. */
export class ChiffrementMotifsJustificatifs1790467200000 implements MigrationInterface {
  name = "ChiffrementMotifsJustificatifs1790467200000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    const lignes = (await queryRunner.query(`SELECT "id", "motifJustificatif" FROM "presences" WHERE "motifJustificatif" IS NOT NULL`)) as LigneMotif[];
    for (const ligne of lignes) {
      await queryRunner.query(`UPDATE "presences" SET "motifJustificatif" = $1 WHERE "id" = $2`, [chiffrer(ligne.motifJustificatif!), ligne.id]);
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    const lignes = (await queryRunner.query(`SELECT "id", "motifJustificatif" FROM "presences" WHERE "motifJustificatif" IS NOT NULL`)) as LigneMotif[];
    for (const ligne of lignes) {
      await queryRunner.query(`UPDATE "presences" SET "motifJustificatif" = $1 WHERE "id" = $2`, [dechiffrer(ligne.motifJustificatif!), ligne.id]);
    }
  }
}
