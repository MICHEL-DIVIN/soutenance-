import { MigrationInterface, QueryRunner } from "typeorm";

/**
 * Depuis CycleSemestreLicenceMaster, une année a deux calendriers de semestres (licence et master) qui se
 * chevauchent légitimement : « Semestre 1 » licence et « Semestre 1 » master peuvent coexister la même année.
 * L'unicité du libellé posée par IntegriteDonnees (par année) devient donc une unicité par (année, cycle).
 *
 * Même règle « la fin ne précède jamais le début » pour le calendrier académique (CalendrierAcademique), que
 * IntegriteDonnees ne connaissait pas encore.
 *
 * Postérieure aux migrations qu'elle concilie, quel que soit l'ordre dans lequel une base les a reçues
 * (une base neuve passe CycleSemestre puis IntegriteDonnees ; Supabase a reçu IntegriteDonnees en premier).
 */
export class IntegriteCyclesEtCalendrier1790640100000 implements MigrationInterface {
  name = "IntegriteCyclesEtCalendrier1790640100000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS "public"."UQ_semestres_libelle"`);
    await queryRunner.query(`CREATE UNIQUE INDEX "UQ_semestres_libelle" ON "semestres" ("anneeId", "cycle", lower(btrim("libelle")))`);
    const inverses: unknown[] = await queryRunner.query(`SELECT "id" FROM "evenements_academiques" WHERE "dateFin" < "dateDebut"`);
    if (inverses.length) throw new Error(`Migration interrompue : ${inverses.length} événement(s) académique(s) se terminent avant de commencer, à corriger d'abord.`);
    await queryRunner.query(`ALTER TABLE "evenements_academiques" ADD CONSTRAINT "CHK_evenements_dates" CHECK ("dateFin" >= "dateDebut")`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "evenements_academiques" DROP CONSTRAINT "CHK_evenements_dates"`);
    await queryRunner.query(`DROP INDEX "public"."UQ_semestres_libelle"`);
    await queryRunner.query(`CREATE UNIQUE INDEX "UQ_semestres_libelle" ON "semestres" ("anneeId", lower(btrim("libelle")))`);
  }
}
