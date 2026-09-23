import { MigrationInterface, QueryRunner } from "typeorm";

export class AjoutEnvoisSms1790074059766 implements MigrationInterface {
    name = 'AjoutEnvoisSms1790074059766'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`CREATE TYPE "public"."objet_sms" AS ENUM('absence', 'regularisation', 'mot_de_passe_temporaire', 'code_verification', 'compte', 'changement_telephone')`);
        await queryRunner.query(`CREATE TYPE "public"."statut_envoi_sms" AS ENUM('en_attente', 'envoye', 'echec', 'non_configure', 'bloque', 'simule')`);
        await queryRunner.query(`CREATE TABLE "envois_sms" ("id" text NOT NULL, "date" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "destinataire" text NOT NULL, "message" text NOT NULL, "objet" "public"."objet_sms" NOT NULL, "etudiantId" text, "statut" "public"."statut_envoi_sms" NOT NULL DEFAULT 'en_attente', "tentatives" integer NOT NULL DEFAULT '0', "prochaineTentative" TIMESTAMP WITH TIME ZONE, "envoyeLe" TIMESTAMP WITH TIME ZONE, "idExterne" text, "erreur" text, CONSTRAINT "PK_87b812b32344bc7c0a6e2690c27" PRIMARY KEY ("id"))`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`DROP TABLE "envois_sms"`);
        await queryRunner.query(`DROP TYPE "public"."statut_envoi_sms"`);
        await queryRunner.query(`DROP TYPE "public"."objet_sms"`);
    }

}
