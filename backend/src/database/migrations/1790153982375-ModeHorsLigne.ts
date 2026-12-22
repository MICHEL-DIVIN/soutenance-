import { MigrationInterface, QueryRunner } from "typeorm";

export class ModeHorsLigne1790153982375 implements MigrationInterface {
    name = 'ModeHorsLigne1790153982375'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "seances" DROP COLUMN "codeQRCourant"`);
        await queryRunner.query(`ALTER TABLE "seances" DROP COLUMN "qrGenereA"`);
        await queryRunner.query(`ALTER TABLE "seances" ADD "secretSeance" text`);
        await queryRunner.query(`ALTER TABLE "presences" ADD "identifiantAppareilPointage" text`);
        await queryRunner.query(`ALTER TABLE "presences" ADD "latPointage" double precision`);
        await queryRunner.query(`ALTER TABLE "presences" ADD "lngPointage" double precision`);
        await queryRunner.query(`ALTER TABLE "presences" ADD "precisionPointage" double precision`);
        await queryRunner.query(`ALTER TABLE "presences" ADD "horodatageScanClient" TIMESTAMP WITH TIME ZONE`);
        await queryRunner.query(`ALTER TYPE "public"."mode_validation" ADD VALUE 'automatique_differe'`);
        // Empêche un même appareil physique d'être pinné à deux comptes étudiants différents (CU9, CU10 hors
        // ligne) - restreint aux étudiants par construction : un enseignant peut partager un appareil avec un
        // étudiant sans jamais heurter cette contrainte, l'asymétrie enseignant/étudiant existante est préservée.
        await queryRunner.query(`CREATE UNIQUE INDEX "IDX_appareil_unique_etudiant" ON "utilisateurs" ("identifiantAppareil") WHERE "type" = 'etudiant' AND "identifiantAppareil" IS NOT NULL`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`DROP INDEX "public"."IDX_appareil_unique_etudiant"`);
        await queryRunner.query(`CREATE TYPE "public"."mode_validation_old" AS ENUM('automatique', 'manuel')`);
        await queryRunner.query(`ALTER TABLE "presences" ALTER COLUMN "modeValidation" TYPE "public"."mode_validation_old" USING "modeValidation"::"text"::"public"."mode_validation_old"`);
        await queryRunner.query(`DROP TYPE "public"."mode_validation"`);
        await queryRunner.query(`ALTER TYPE "public"."mode_validation_old" RENAME TO "mode_validation"`);
        await queryRunner.query(`ALTER TABLE "presences" DROP COLUMN "horodatageScanClient"`);
        await queryRunner.query(`ALTER TABLE "presences" DROP COLUMN "precisionPointage"`);
        await queryRunner.query(`ALTER TABLE "presences" DROP COLUMN "lngPointage"`);
        await queryRunner.query(`ALTER TABLE "presences" DROP COLUMN "latPointage"`);
        await queryRunner.query(`ALTER TABLE "presences" DROP COLUMN "identifiantAppareilPointage"`);
        await queryRunner.query(`ALTER TABLE "seances" DROP COLUMN "secretSeance"`);
        await queryRunner.query(`ALTER TABLE "seances" ADD "qrGenereA" TIMESTAMP WITH TIME ZONE`);
        await queryRunner.query(`ALTER TABLE "seances" ADD "codeQRCourant" text`);
    }

}
