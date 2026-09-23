import { MigrationInterface, QueryRunner } from "typeorm";

export class InscriptionsEtPointage1790078178090 implements MigrationInterface {
    name = 'InscriptionsEtPointage1790078178090'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`CREATE TYPE "public"."statut_inscription" AS ENUM('actif', 'redoublant', 'transfere', 'abandonne')`);
        await queryRunner.query(`CREATE TABLE "inscriptions" ("id" text NOT NULL, "etudiantId" text NOT NULL, "classeId" text NOT NULL, "anneeId" text NOT NULL, "dateInscription" date NOT NULL, "statut" "public"."statut_inscription" NOT NULL DEFAULT 'actif', CONSTRAINT "PK_5443e2ee91338d76cac5de12f41" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE INDEX "IDX_85ff69c9c77fa4f743bca7dff5" ON "inscriptions"  ("etudiantId") `);
        await queryRunner.query(`CREATE INDEX "IDX_9abd83e28f19c34dc136b19ac2" ON "inscriptions"  ("classeId") `);
        await queryRunner.query(`CREATE INDEX "IDX_bf327adffe0cb8d1e00b7532f8" ON "inscriptions"  ("anneeId") `);
        await queryRunner.query(`CREATE INDEX "IDX_a9ef99db2f3687293c1a5176ba" ON "inscriptions"  ("etudiantId", "anneeId") `);
        await queryRunner.query(`CREATE TYPE "public"."statut_presence" AS ENUM('present', 'absent', 'absent_justifie')`);
        await queryRunner.query(`CREATE TYPE "public"."mode_validation" AS ENUM('automatique', 'manuel')`);
        await queryRunner.query(`CREATE TYPE "public"."statut_justificatif" AS ENUM('en_attente', 'valide', 'refuse')`);
        await queryRunner.query(`CREATE TABLE "presences" ("id" text NOT NULL, "seanceId" text NOT NULL, "etudiantId" text NOT NULL, "statut" "public"."statut_presence" NOT NULL, "heureValidation" TIMESTAMP WITH TIME ZONE NOT NULL, "modeValidation" "public"."mode_validation" NOT NULL, "sansTelephone" boolean NOT NULL DEFAULT false, "motifJustificatif" text, "fichierJustificatif" text, "dateValidationJustificatif" TIMESTAMP WITH TIME ZONE, "statutValidationJustificatif" "public"."statut_justificatif", CONSTRAINT "PK_954405226c89821ea470763df3c" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE INDEX "IDX_c2cd5f86b2bc59d7f3cc7b63a8" ON "presences"  ("seanceId") `);
        await queryRunner.query(`CREATE INDEX "IDX_1cbfed696b9b18936896f08c58" ON "presences"  ("etudiantId") `);
        await queryRunner.query(`CREATE UNIQUE INDEX "IDX_653225998df631cf1067caa130" ON "presences"  ("seanceId", "etudiantId") `);
        await queryRunner.query(`ALTER TABLE "inscriptions" ADD CONSTRAINT "FK_85ff69c9c77fa4f743bca7dff5a" FOREIGN KEY ("etudiantId") REFERENCES "utilisateurs"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "inscriptions" ADD CONSTRAINT "FK_9abd83e28f19c34dc136b19ac2b" FOREIGN KEY ("classeId") REFERENCES "classes"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "inscriptions" ADD CONSTRAINT "FK_bf327adffe0cb8d1e00b7532f84" FOREIGN KEY ("anneeId") REFERENCES "annees_academiques"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "presences" ADD CONSTRAINT "FK_c2cd5f86b2bc59d7f3cc7b63a83" FOREIGN KEY ("seanceId") REFERENCES "seances"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "presences" ADD CONSTRAINT "FK_1cbfed696b9b18936896f08c58f" FOREIGN KEY ("etudiantId") REFERENCES "utilisateurs"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "presences" DROP CONSTRAINT "FK_1cbfed696b9b18936896f08c58f"`);
        await queryRunner.query(`ALTER TABLE "presences" DROP CONSTRAINT "FK_c2cd5f86b2bc59d7f3cc7b63a83"`);
        await queryRunner.query(`ALTER TABLE "inscriptions" DROP CONSTRAINT "FK_bf327adffe0cb8d1e00b7532f84"`);
        await queryRunner.query(`ALTER TABLE "inscriptions" DROP CONSTRAINT "FK_9abd83e28f19c34dc136b19ac2b"`);
        await queryRunner.query(`ALTER TABLE "inscriptions" DROP CONSTRAINT "FK_85ff69c9c77fa4f743bca7dff5a"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_653225998df631cf1067caa130"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_1cbfed696b9b18936896f08c58"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_c2cd5f86b2bc59d7f3cc7b63a8"`);
        await queryRunner.query(`DROP TABLE "presences"`);
        await queryRunner.query(`DROP TYPE "public"."statut_justificatif"`);
        await queryRunner.query(`DROP TYPE "public"."mode_validation"`);
        await queryRunner.query(`DROP TYPE "public"."statut_presence"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_a9ef99db2f3687293c1a5176ba"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_bf327adffe0cb8d1e00b7532f8"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_9abd83e28f19c34dc136b19ac2"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_85ff69c9c77fa4f743bca7dff5"`);
        await queryRunner.query(`DROP TABLE "inscriptions"`);
        await queryRunner.query(`DROP TYPE "public"."statut_inscription"`);
    }

}
