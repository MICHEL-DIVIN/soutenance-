import { MigrationInterface, QueryRunner } from "typeorm";

export class InitSchema1790072266681 implements MigrationInterface {
    name = 'InitSchema1790072266681'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`CREATE TYPE "public"."statut_compte" AS ENUM('en_attente_activation', 'actif', 'suspendu')`);
        await queryRunner.query(`CREATE TYPE "public"."fonction_administrative" AS ENUM('Gestionnaire de scolarité', 'Direction')`);
        await queryRunner.query(`CREATE TABLE "utilisateurs" ("id" text NOT NULL, "identifiant" text NOT NULL, "nom" text NOT NULL, "prenom" text NOT NULL, "contact" text NOT NULL, "dernierAcces" TIMESTAMP WITH TIME ZONE, "statutCompte" "public"."statut_compte" NOT NULL DEFAULT 'en_attente_activation', "identifiantAppareil" text, "motDePasseAChanger" boolean NOT NULL DEFAULT false, "motDePasseHash" text, "creeLe" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "matricule" text, "specialite" text, "roleAdministratif" text, "dateNaissance" date, "fonction" "public"."fonction_administrative", "type" character varying NOT NULL, CONSTRAINT "PK_d3c39b551c51a0bdc76e07b9197" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE UNIQUE INDEX "IDX_e9ebf77828590a98616c7c24c4" ON "utilisateurs"  ("identifiant") `);
        await queryRunner.query(`CREATE INDEX "IDX_5c321c79b5a1455540620a412b" ON "utilisateurs"  ("type") `);
        await queryRunner.query(`CREATE TYPE "public"."objet_code" AS ENUM('reinitialisation', 'telephone')`);
        await queryRunner.query(`CREATE TABLE "codes_verification" ("id" text NOT NULL, "objet" "public"."objet_code" NOT NULL, "utilisateurId" text NOT NULL, "codeHash" text NOT NULL, "nouveauContact" text, "creeLe" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "expireA" TIMESTAMP WITH TIME ZONE NOT NULL, "utilise" boolean NOT NULL DEFAULT false, "tentatives" integer NOT NULL DEFAULT '0', CONSTRAINT "PK_d3c1197c241441c98b28eb6e7d1" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE INDEX "IDX_dae5038c3ecddd22d56a59201d" ON "codes_verification"  ("utilisateurId") `);
        await queryRunner.query(`CREATE TYPE "public"."client_session" AS ENUM('web', 'mobile')`);
        await queryRunner.query(`CREATE TABLE "sessions" ("id" text NOT NULL, "tokenHash" text NOT NULL, "utilisateurId" text NOT NULL, "client" "public"."client_session" NOT NULL, "creeLe" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "expiresAt" TIMESTAMP WITH TIME ZONE NOT NULL, CONSTRAINT "PK_3238ef96f18b355b671619111bc" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE UNIQUE INDEX "IDX_bace6c68efc156fddac9b14bda" ON "sessions"  ("tokenHash") `);
        await queryRunner.query(`CREATE INDEX "IDX_bbd758c09355a32c80a2b21232" ON "sessions"  ("utilisateurId") `);
        await queryRunner.query(`CREATE TABLE "sequences" ("key" text NOT NULL, "value" integer NOT NULL DEFAULT '0', CONSTRAINT "PK_bc5044d32c589f8c94f230098dc" PRIMARY KEY ("key"))`);
        await queryRunner.query(`CREATE TABLE "parents" ("id" text NOT NULL, "nom" text NOT NULL, "prenom" text NOT NULL, "contact" text NOT NULL, "lienFiliation" text NOT NULL, CONSTRAINT "PK_9a4dc67c7b8e6a9cb918938d353" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE TABLE "parents_etudiants" ("etudiant_id" text NOT NULL, "parent_id" text NOT NULL, CONSTRAINT "PK_9a5a0303b6e8e6cfcc3a6affbf6" PRIMARY KEY ("etudiant_id", "parent_id"))`);
        await queryRunner.query(`CREATE INDEX "IDX_39b71ef3def33d53b1416ab3f0" ON "parents_etudiants"  ("etudiant_id") `);
        await queryRunner.query(`CREATE INDEX "IDX_b971465b001e70fe8e92f30a02" ON "parents_etudiants"  ("parent_id") `);
        await queryRunner.query(`ALTER TABLE "codes_verification" ADD CONSTRAINT "FK_dae5038c3ecddd22d56a59201df" FOREIGN KEY ("utilisateurId") REFERENCES "utilisateurs"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "sessions" ADD CONSTRAINT "FK_bbd758c09355a32c80a2b212328" FOREIGN KEY ("utilisateurId") REFERENCES "utilisateurs"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "parents_etudiants" ADD CONSTRAINT "FK_39b71ef3def33d53b1416ab3f0f" FOREIGN KEY ("etudiant_id") REFERENCES "utilisateurs"("id") ON DELETE CASCADE ON UPDATE CASCADE`);
        await queryRunner.query(`ALTER TABLE "parents_etudiants" ADD CONSTRAINT "FK_b971465b001e70fe8e92f30a027" FOREIGN KEY ("parent_id") REFERENCES "parents"("id") ON DELETE CASCADE ON UPDATE CASCADE`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "parents_etudiants" DROP CONSTRAINT "FK_b971465b001e70fe8e92f30a027"`);
        await queryRunner.query(`ALTER TABLE "parents_etudiants" DROP CONSTRAINT "FK_39b71ef3def33d53b1416ab3f0f"`);
        await queryRunner.query(`ALTER TABLE "sessions" DROP CONSTRAINT "FK_bbd758c09355a32c80a2b212328"`);
        await queryRunner.query(`ALTER TABLE "codes_verification" DROP CONSTRAINT "FK_dae5038c3ecddd22d56a59201df"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_b971465b001e70fe8e92f30a02"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_39b71ef3def33d53b1416ab3f0"`);
        await queryRunner.query(`DROP TABLE "parents_etudiants"`);
        await queryRunner.query(`DROP TABLE "parents"`);
        await queryRunner.query(`DROP TABLE "sequences"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_bbd758c09355a32c80a2b21232"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_bace6c68efc156fddac9b14bda"`);
        await queryRunner.query(`DROP TABLE "sessions"`);
        await queryRunner.query(`DROP TYPE "public"."client_session"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_dae5038c3ecddd22d56a59201d"`);
        await queryRunner.query(`DROP TABLE "codes_verification"`);
        await queryRunner.query(`DROP TYPE "public"."objet_code"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_5c321c79b5a1455540620a412b"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_e9ebf77828590a98616c7c24c4"`);
        await queryRunner.query(`DROP TABLE "utilisateurs"`);
        await queryRunner.query(`DROP TYPE "public"."fonction_administrative"`);
        await queryRunner.query(`DROP TYPE "public"."statut_compte"`);
    }

}
