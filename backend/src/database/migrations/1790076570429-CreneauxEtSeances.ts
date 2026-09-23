import { MigrationInterface, QueryRunner } from "typeorm";

export class CreneauxEtSeances1790076570429 implements MigrationInterface {
    name = 'CreneauxEtSeances1790076570429'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`CREATE TYPE "public"."jour" AS ENUM('lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi')`);
        await queryRunner.query(`CREATE TYPE "public"."statut_emploi_du_temps" AS ENUM('brouillon', 'publie')`);
        await queryRunner.query(`CREATE TABLE "emplois_du_temps" ("id" text NOT NULL, "jour" "public"."jour" NOT NULL, "heureDebut" text NOT NULL, "heureFin" text NOT NULL, "statut" "public"."statut_emploi_du_temps" NOT NULL DEFAULT 'brouillon', "ueId" text NOT NULL, "enseignantId" text NOT NULL, "classeId" text NOT NULL, "salleId" text NOT NULL, "semestreId" text NOT NULL, CONSTRAINT "PK_0477632b593c3aad020af139f4e" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE INDEX "IDX_9a0446e80d54a7808593b61f7d" ON "emplois_du_temps"  ("ueId") `);
        await queryRunner.query(`CREATE INDEX "IDX_d7a1cdddbc1f6cb93ef01ecd17" ON "emplois_du_temps"  ("enseignantId") `);
        await queryRunner.query(`CREATE INDEX "IDX_973a8482d6be3bf5cfe3989cdf" ON "emplois_du_temps"  ("classeId") `);
        await queryRunner.query(`CREATE INDEX "IDX_2224f6dc6cde80410149a8928d" ON "emplois_du_temps"  ("salleId") `);
        await queryRunner.query(`CREATE INDEX "IDX_45b25f2be6124bcfecc88e3c46" ON "emplois_du_temps"  ("semestreId") `);
        await queryRunner.query(`CREATE INDEX "IDX_b3e4a8c6a2a744ccaea328f7de" ON "emplois_du_temps"  ("semestreId", "jour") `);
        await queryRunner.query(`CREATE TYPE "public"."statut_seance" AS ENUM('prevue', 'en_cours', 'effectuee', 'annulee', 'reportee')`);
        await queryRunner.query(`CREATE TABLE "seances" ("id" text NOT NULL, "emploiDuTempsId" text NOT NULL, "date" date NOT NULL, "heureDebut" text NOT NULL, "heureFin" text NOT NULL, "statut" "public"."statut_seance" NOT NULL DEFAULT 'prevue', "horodatageDemarrage" TIMESTAMP WITH TIME ZONE, "horodatageCloture" TIMESTAMP WITH TIME ZONE, "codeQRCourant" text, "qrGenereA" TIMESTAMP WITH TIME ZONE, "remplacantId" text, "salleId" text, "reportDeId" text, CONSTRAINT "PK_bbd383492fbce53bff37c1e6e7e" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE INDEX "IDX_4518ab63f8a9851e24467debde" ON "seances"  ("emploiDuTempsId") `);
        await queryRunner.query(`CREATE UNIQUE INDEX "IDX_e490b19159aec3a2873bbb28b6" ON "seances"  ("emploiDuTempsId", "date") `);
        await queryRunner.query(`ALTER TABLE "emplois_du_temps" ADD CONSTRAINT "FK_9a0446e80d54a7808593b61f7d7" FOREIGN KEY ("ueId") REFERENCES "ues"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "emplois_du_temps" ADD CONSTRAINT "FK_d7a1cdddbc1f6cb93ef01ecd175" FOREIGN KEY ("enseignantId") REFERENCES "utilisateurs"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "emplois_du_temps" ADD CONSTRAINT "FK_973a8482d6be3bf5cfe3989cdf1" FOREIGN KEY ("classeId") REFERENCES "classes"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "emplois_du_temps" ADD CONSTRAINT "FK_2224f6dc6cde80410149a8928d0" FOREIGN KEY ("salleId") REFERENCES "salles"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "emplois_du_temps" ADD CONSTRAINT "FK_45b25f2be6124bcfecc88e3c46f" FOREIGN KEY ("semestreId") REFERENCES "semestres"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "seances" ADD CONSTRAINT "FK_4518ab63f8a9851e24467debde9" FOREIGN KEY ("emploiDuTempsId") REFERENCES "emplois_du_temps"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "seances" ADD CONSTRAINT "FK_c656be192d000b997d4333d4661" FOREIGN KEY ("remplacantId") REFERENCES "utilisateurs"("id") ON DELETE SET NULL ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "seances" ADD CONSTRAINT "FK_41e56c5d3e1398a63cd926a186c" FOREIGN KEY ("salleId") REFERENCES "salles"("id") ON DELETE SET NULL ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "seances" ADD CONSTRAINT "FK_dc54b03731cd6b7746e9683c078" FOREIGN KEY ("reportDeId") REFERENCES "seances"("id") ON DELETE SET NULL ON UPDATE NO ACTION`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "seances" DROP CONSTRAINT "FK_dc54b03731cd6b7746e9683c078"`);
        await queryRunner.query(`ALTER TABLE "seances" DROP CONSTRAINT "FK_41e56c5d3e1398a63cd926a186c"`);
        await queryRunner.query(`ALTER TABLE "seances" DROP CONSTRAINT "FK_c656be192d000b997d4333d4661"`);
        await queryRunner.query(`ALTER TABLE "seances" DROP CONSTRAINT "FK_4518ab63f8a9851e24467debde9"`);
        await queryRunner.query(`ALTER TABLE "emplois_du_temps" DROP CONSTRAINT "FK_45b25f2be6124bcfecc88e3c46f"`);
        await queryRunner.query(`ALTER TABLE "emplois_du_temps" DROP CONSTRAINT "FK_2224f6dc6cde80410149a8928d0"`);
        await queryRunner.query(`ALTER TABLE "emplois_du_temps" DROP CONSTRAINT "FK_973a8482d6be3bf5cfe3989cdf1"`);
        await queryRunner.query(`ALTER TABLE "emplois_du_temps" DROP CONSTRAINT "FK_d7a1cdddbc1f6cb93ef01ecd175"`);
        await queryRunner.query(`ALTER TABLE "emplois_du_temps" DROP CONSTRAINT "FK_9a0446e80d54a7808593b61f7d7"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_e490b19159aec3a2873bbb28b6"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_4518ab63f8a9851e24467debde"`);
        await queryRunner.query(`DROP TABLE "seances"`);
        await queryRunner.query(`DROP TYPE "public"."statut_seance"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_b3e4a8c6a2a744ccaea328f7de"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_45b25f2be6124bcfecc88e3c46"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_2224f6dc6cde80410149a8928d"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_973a8482d6be3bf5cfe3989cdf"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_d7a1cdddbc1f6cb93ef01ecd17"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_9a0446e80d54a7808593b61f7d"`);
        await queryRunner.query(`DROP TABLE "emplois_du_temps"`);
        await queryRunner.query(`DROP TYPE "public"."statut_emploi_du_temps"`);
        await queryRunner.query(`DROP TYPE "public"."jour"`);
    }

}
