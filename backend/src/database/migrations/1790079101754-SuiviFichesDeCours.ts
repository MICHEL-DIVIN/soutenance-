import { MigrationInterface, QueryRunner } from "typeorm";

export class SuiviFichesDeCours1790079101754 implements MigrationInterface {
    name = 'SuiviFichesDeCours1790079101754'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`CREATE TYPE "public"."role_bureau" AS ENUM('delegue', 'sous_delegue')`);
        await queryRunner.query(`CREATE TABLE "bureaux_de_classe" ("id" text NOT NULL, "classeId" text NOT NULL, "anneeId" text NOT NULL, "etudiantId" text NOT NULL, "role" "public"."role_bureau" NOT NULL, "dateElection" date NOT NULL, CONSTRAINT "PK_379c1c25709109370e23f6d5415" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE INDEX "IDX_217745c42177bb88e0a42553e2" ON "bureaux_de_classe"  ("classeId") `);
        await queryRunner.query(`CREATE INDEX "IDX_51a85942f1361f1793c2142801" ON "bureaux_de_classe"  ("anneeId") `);
        await queryRunner.query(`CREATE INDEX "IDX_762a6488e53d004f970f15f789" ON "bureaux_de_classe"  ("etudiantId") `);
        await queryRunner.query(`CREATE INDEX "IDX_223074d522d31c68492e958bab" ON "bureaux_de_classe"  ("classeId", "anneeId", "role") `);
        await queryRunner.query(`CREATE TYPE "public"."statut_signature" AS ENUM('en_attente', 'signe', 'conteste')`);
        await queryRunner.query(`CREATE TABLE "fiches_de_cours" ("id" text NOT NULL, "seanceId" text NOT NULL, "redacteurId" text NOT NULL, "signataireId" text NOT NULL, "contenuTraite" text NOT NULL, "dateSaisie" TIMESTAMP WITH TIME ZONE NOT NULL, "remarques" text NOT NULL, "dateSignature" TIMESTAMP WITH TIME ZONE, "statutSignature" "public"."statut_signature" NOT NULL DEFAULT 'en_attente', "motifContestation" text, "signature" jsonb, "empreinteSignature" text, CONSTRAINT "PK_b548e3718b355b48099e8a2df92" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE TABLE "fiches_chapitres" ("fiche_id" text NOT NULL, "chapitre_id" text NOT NULL, CONSTRAINT "PK_47aea359c661e2e88aa4d8512de" PRIMARY KEY ("fiche_id", "chapitre_id"))`);
        await queryRunner.query(`CREATE INDEX "IDX_0220c9f9daf0f05f440cb8985f" ON "fiches_chapitres"  ("fiche_id") `);
        await queryRunner.query(`CREATE INDEX "IDX_cad8f0225d043d07fbf9e67f58" ON "fiches_chapitres"  ("chapitre_id") `);
        await queryRunner.query(`ALTER TABLE "bureaux_de_classe" ADD CONSTRAINT "FK_217745c42177bb88e0a42553e2e" FOREIGN KEY ("classeId") REFERENCES "classes"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "bureaux_de_classe" ADD CONSTRAINT "FK_51a85942f1361f1793c2142801a" FOREIGN KEY ("anneeId") REFERENCES "annees_academiques"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "bureaux_de_classe" ADD CONSTRAINT "FK_762a6488e53d004f970f15f789b" FOREIGN KEY ("etudiantId") REFERENCES "utilisateurs"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "fiches_de_cours" ADD CONSTRAINT "FK_e4af57fd6345f112448ff8d8873" FOREIGN KEY ("seanceId") REFERENCES "seances"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "fiches_de_cours" ADD CONSTRAINT "FK_ce393c7a30d80c614b9220f8c49" FOREIGN KEY ("redacteurId") REFERENCES "utilisateurs"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "fiches_de_cours" ADD CONSTRAINT "FK_94c985709dfe990c4b67b56ca35" FOREIGN KEY ("signataireId") REFERENCES "utilisateurs"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "fiches_chapitres" ADD CONSTRAINT "FK_0220c9f9daf0f05f440cb8985f9" FOREIGN KEY ("fiche_id") REFERENCES "fiches_de_cours"("id") ON DELETE CASCADE ON UPDATE CASCADE`);
        await queryRunner.query(`ALTER TABLE "fiches_chapitres" ADD CONSTRAINT "FK_cad8f0225d043d07fbf9e67f580" FOREIGN KEY ("chapitre_id") REFERENCES "chapitres"("id") ON DELETE CASCADE ON UPDATE CASCADE`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "fiches_chapitres" DROP CONSTRAINT "FK_cad8f0225d043d07fbf9e67f580"`);
        await queryRunner.query(`ALTER TABLE "fiches_chapitres" DROP CONSTRAINT "FK_0220c9f9daf0f05f440cb8985f9"`);
        await queryRunner.query(`ALTER TABLE "fiches_de_cours" DROP CONSTRAINT "FK_94c985709dfe990c4b67b56ca35"`);
        await queryRunner.query(`ALTER TABLE "fiches_de_cours" DROP CONSTRAINT "FK_ce393c7a30d80c614b9220f8c49"`);
        await queryRunner.query(`ALTER TABLE "fiches_de_cours" DROP CONSTRAINT "FK_e4af57fd6345f112448ff8d8873"`);
        await queryRunner.query(`ALTER TABLE "bureaux_de_classe" DROP CONSTRAINT "FK_762a6488e53d004f970f15f789b"`);
        await queryRunner.query(`ALTER TABLE "bureaux_de_classe" DROP CONSTRAINT "FK_51a85942f1361f1793c2142801a"`);
        await queryRunner.query(`ALTER TABLE "bureaux_de_classe" DROP CONSTRAINT "FK_217745c42177bb88e0a42553e2e"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_cad8f0225d043d07fbf9e67f58"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_0220c9f9daf0f05f440cb8985f"`);
        await queryRunner.query(`DROP TABLE "fiches_chapitres"`);
        await queryRunner.query(`DROP TABLE "fiches_de_cours"`);
        await queryRunner.query(`DROP TYPE "public"."statut_signature"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_223074d522d31c68492e958bab"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_762a6488e53d004f970f15f789"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_51a85942f1361f1793c2142801"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_217745c42177bb88e0a42553e2"`);
        await queryRunner.query(`DROP TABLE "bureaux_de_classe"`);
        await queryRunner.query(`DROP TYPE "public"."role_bureau"`);
    }

}
