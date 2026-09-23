import { MigrationInterface, QueryRunner } from "typeorm";

export class StructureAcademique1790075891728 implements MigrationInterface {
    name = 'StructureAcademique1790075891728'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`CREATE TABLE "annees_academiques" ("id" text NOT NULL, "libelle" text NOT NULL, "dateDebut" date NOT NULL, "dateFin" date NOT NULL, CONSTRAINT "PK_290f582b1509927e067fa0e9cff" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE TABLE "departements" ("id" text NOT NULL, "nom" text NOT NULL, "code" text NOT NULL, CONSTRAINT "PK_2c4850823d8f6ec267b042368da" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE UNIQUE INDEX "IDX_97c0336beb4313c77802996e0b" ON "departements"  ("code") `);
        await queryRunner.query(`CREATE TABLE "ues" ("id" text NOT NULL, "nom" text NOT NULL, "code" text NOT NULL, "volumeHoraire" integer NOT NULL, "departementId" text NOT NULL, "titulaireId" text, CONSTRAINT "PK_d87535196f4fd865729edfe41f7" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE UNIQUE INDEX "IDX_715a786557e37a40a261dca085" ON "ues"  ("code") `);
        await queryRunner.query(`CREATE INDEX "IDX_89ce5a4a69239f6f0badf44111" ON "ues"  ("departementId") `);
        await queryRunner.query(`CREATE TABLE "chapitres" ("id" text NOT NULL, "ueId" text NOT NULL, "parentId" text, "titre" text NOT NULL, "objectifPedagogique" text NOT NULL, "ordre" integer NOT NULL, CONSTRAINT "PK_459d3f74aed248156ce4f39bb0f" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE INDEX "IDX_a433a27d8a5b3cd70b881b6158" ON "chapitres"  ("ueId") `);
        await queryRunner.query(`CREATE TYPE "public"."niveau" AS ENUM('L1', 'L2', 'L3', 'M1', 'M2', 'D1', 'D2', 'D3')`);
        await queryRunner.query(`CREATE TABLE "classes" ("id" text NOT NULL, "nom" text NOT NULL, "filiere" text NOT NULL, "niveau" "public"."niveau" NOT NULL, "departementId" text NOT NULL, CONSTRAINT "PK_e207aa15404e9b2ce35910f9f7f" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE INDEX "IDX_65f6f89281b5d5f3f7ff76fc4d" ON "classes"  ("departementId") `);
        await queryRunner.query(`CREATE TABLE "salles" ("id" text NOT NULL, "nom" text NOT NULL, "capacite" integer NOT NULL, "batiment" text NOT NULL, CONSTRAINT "PK_86ee5dc42eba98a2c07006c3c10" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE TABLE "semestres" ("id" text NOT NULL, "anneeId" text NOT NULL, "libelle" text NOT NULL, "dateDebut" date NOT NULL, "dateFin" date NOT NULL, CONSTRAINT "PK_36c741654af49e9d3952b220269" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE INDEX "IDX_d6de0248d11f02fb59e83fc932" ON "semestres"  ("anneeId") `);
        await queryRunner.query(`ALTER TABLE "ues" ADD CONSTRAINT "FK_89ce5a4a69239f6f0badf44111d" FOREIGN KEY ("departementId") REFERENCES "departements"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "ues" ADD CONSTRAINT "FK_e5263fcfeeb4fb2fed509cec02a" FOREIGN KEY ("titulaireId") REFERENCES "utilisateurs"("id") ON DELETE SET NULL ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "chapitres" ADD CONSTRAINT "FK_a433a27d8a5b3cd70b881b61588" FOREIGN KEY ("ueId") REFERENCES "ues"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "chapitres" ADD CONSTRAINT "FK_07e43677225dee3b83c7e81127f" FOREIGN KEY ("parentId") REFERENCES "chapitres"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "classes" ADD CONSTRAINT "FK_65f6f89281b5d5f3f7ff76fc4db" FOREIGN KEY ("departementId") REFERENCES "departements"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "semestres" ADD CONSTRAINT "FK_d6de0248d11f02fb59e83fc932c" FOREIGN KEY ("anneeId") REFERENCES "annees_academiques"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "semestres" DROP CONSTRAINT "FK_d6de0248d11f02fb59e83fc932c"`);
        await queryRunner.query(`ALTER TABLE "classes" DROP CONSTRAINT "FK_65f6f89281b5d5f3f7ff76fc4db"`);
        await queryRunner.query(`ALTER TABLE "chapitres" DROP CONSTRAINT "FK_07e43677225dee3b83c7e81127f"`);
        await queryRunner.query(`ALTER TABLE "chapitres" DROP CONSTRAINT "FK_a433a27d8a5b3cd70b881b61588"`);
        await queryRunner.query(`ALTER TABLE "ues" DROP CONSTRAINT "FK_e5263fcfeeb4fb2fed509cec02a"`);
        await queryRunner.query(`ALTER TABLE "ues" DROP CONSTRAINT "FK_89ce5a4a69239f6f0badf44111d"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_d6de0248d11f02fb59e83fc932"`);
        await queryRunner.query(`DROP TABLE "semestres"`);
        await queryRunner.query(`DROP TABLE "salles"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_65f6f89281b5d5f3f7ff76fc4d"`);
        await queryRunner.query(`DROP TABLE "classes"`);
        await queryRunner.query(`DROP TYPE "public"."niveau"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_a433a27d8a5b3cd70b881b6158"`);
        await queryRunner.query(`DROP TABLE "chapitres"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_89ce5a4a69239f6f0badf44111"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_715a786557e37a40a261dca085"`);
        await queryRunner.query(`DROP TABLE "ues"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_97c0336beb4313c77802996e0b"`);
        await queryRunner.query(`DROP TABLE "departements"`);
        await queryRunner.query(`DROP TABLE "annees_academiques"`);
    }

}
