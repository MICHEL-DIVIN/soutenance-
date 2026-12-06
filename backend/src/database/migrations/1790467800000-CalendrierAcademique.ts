import { MigrationInterface, QueryRunner } from "typeorm";

/**
 * CU37 - calendrier académique institutionnel (congés, sessions d'examens, conseils pédagogiques,
 * soutenances, concours d'entrée...), distinct de l'emploi du temps par classe. Table vide à la création :
 * aucun événement n'est inventé ici, la Direction les saisit via l'interface une fois la migration appliquée.
 */
export class CalendrierAcademique1790467800000 implements MigrationInterface {
  name = "CalendrierAcademique1790467800000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TYPE "public"."type_evenement_academique" AS ENUM('conge', 'session_examens', 'session_rattrapage', 'soutenances', 'conseil_pedagogique', 'concours_entree', 'resultats', 'autre')`,
    );
    await queryRunner.query(`CREATE TYPE "public"."parite_semestre" AS ENUM('impairs', 'pairs')`);
    await queryRunner.query(`
      CREATE TABLE "evenements_academiques" (
        "id" text NOT NULL,
        "anneeId" text NOT NULL,
        "type" "public"."type_evenement_academique" NOT NULL,
        "libelle" text NOT NULL,
        "dateDebut" date NOT NULL,
        "dateFin" date NOT NULL,
        "semestresConcernes" "public"."parite_semestre",
        CONSTRAINT "PK_evenements_academiques" PRIMARY KEY ("id"),
        CONSTRAINT "FK_evenements_academiques_annee" FOREIGN KEY ("anneeId") REFERENCES "annees_academiques"("id") ON DELETE CASCADE
      )
    `);
    await queryRunner.query(`CREATE INDEX "IDX_evenements_academiques_anneeId" ON "evenements_academiques" ("anneeId")`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "evenements_academiques"`);
    await queryRunner.query(`DROP TYPE "public"."parite_semestre"`);
    await queryRunner.query(`DROP TYPE "public"."type_evenement_academique"`);
  }
}
