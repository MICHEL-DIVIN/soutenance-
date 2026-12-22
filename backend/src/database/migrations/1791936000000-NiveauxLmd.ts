import { MigrationInterface, QueryRunner } from "typeorm";

/**
 * Le CFI-CIRAS n'a que la licence et le master : le niveau d'une classe va de Licence 1 à Master 2
 * (L1, L2, L3, M1, M2). Les valeurs du doctorat (D1, D2, D3) sont retirées du type. La migration s'arrête
 * si une classe utilise encore l'une d'elles, pour ne rien perdre en silence.
 */
export class NiveauxLmd1791936000000 implements MigrationInterface {
  name = "NiveauxLmd1791936000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    const restantes: { nombre: string }[] = await queryRunner.query(`SELECT COUNT(*) AS "nombre" FROM "classes" WHERE "niveau"::text IN ('D1', 'D2', 'D3')`);
    if (Number(restantes[0]?.nombre ?? 0) > 0) {
      throw new Error("Des classes ont encore un niveau de doctorat (D1, D2 ou D3) : changez leur niveau avant de relancer la migration.");
    }
    await queryRunner.query(`ALTER TYPE "public"."niveau" RENAME TO "niveau_old"`);
    await queryRunner.query(`CREATE TYPE "public"."niveau" AS ENUM('L1', 'L2', 'L3', 'M1', 'M2')`);
    await queryRunner.query(`ALTER TABLE "classes" ALTER COLUMN "niveau" TYPE "public"."niveau" USING "niveau"::"text"::"public"."niveau"`);
    await queryRunner.query(`DROP TYPE "public"."niveau_old"`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TYPE "public"."niveau" RENAME TO "niveau_old"`);
    await queryRunner.query(`CREATE TYPE "public"."niveau" AS ENUM('L1', 'L2', 'L3', 'M1', 'M2', 'D1', 'D2', 'D3')`);
    await queryRunner.query(`ALTER TABLE "classes" ALTER COLUMN "niveau" TYPE "public"."niveau" USING "niveau"::"text"::"public"."niveau"`);
    await queryRunner.query(`DROP TYPE "public"."niveau_old"`);
  }
}
