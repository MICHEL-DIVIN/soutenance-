import { MigrationInterface, QueryRunner } from "typeorm";

/**
 * Intégrité des données (audit du 20/10/2026) : la base refuse désormais elle-même les doublons et les
 * incohérences que l'application laissait passer.
 *
 * - Unicité des libellés, sans tenir compte de la casse ni des espaces : départements, classes, salles, UE,
 *   années académiques, semestres (dans leur année), chapitres (entre frères) ; identifiant de connexion.
 * - Une inscription par étudiant et par année ; une élection par (classe, année, rôle, date) ; une fiche par
 *   séance ; un numéro de téléphone par compte et par parent.
 * - Cohérence : fin jamais avant le début (années, semestres), strictement après pour les heures (créneaux, séances), capacité et volume horaire
 *   positifs, libellés non vides, chapitre jamais parent de lui-même, années qui ne se chevauchent pas.
 *
 * Avant toute création, la migration cherche les doublons et les incohérences DÉJÀ présents : s'il y en a,
 * elle s'arrête sans rien modifier et les liste, pour qu'ils soient corrigés à la main — jamais supprimés ou
 * fusionnés automatiquement, puisque des présences, des fiches ou des inscriptions peuvent en dépendre.
 */
export class IntegriteDonnees1790640000000 implements MigrationInterface {
  name = "IntegriteDonnees1790640000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    // Réparation : le seed de démo insérait les séances avant de passer les séances passées à « effectuee ».
    // Une séance « prevue » qui a des présences ne peut venir que de là (un scan exige une séance en cours, une
    // clôture la passe à « effectuee ») : elle a bien eu lieu, on la clôture à ses horaires prévus.
    await queryRunner.query(`
      UPDATE "seances" s SET
        "statut" = 'effectuee',
        "horodatageDemarrage" = coalesce(s."horodatageDemarrage", (s."date" + s."heureDebut"::time) AT TIME ZONE 'Africa/Brazzaville'),
        "horodatageCloture" = coalesce(s."horodatageCloture", (s."date" + s."heureFin"::time) AT TIME ZONE 'Africa/Brazzaville')
      WHERE s."statut" = 'prevue' AND EXISTS (SELECT 1 FROM "presences" p WHERE p."seanceId" = s."id")`);

    const verifications: [string, string][] = [
      ["départements de même nom", `SELECT lower(btrim("nom")) AS cle, count(*) AS n FROM "departements" GROUP BY 1 HAVING count(*) > 1`],
      ["classes de même nom", `SELECT lower(btrim("nom")) AS cle, count(*) AS n FROM "classes" GROUP BY 1 HAVING count(*) > 1`],
      ["salles de même nom", `SELECT lower(btrim("nom")) AS cle, count(*) AS n FROM "salles" GROUP BY 1 HAVING count(*) > 1`],
      ["UE de même nom", `SELECT lower(btrim("nom")) AS cle, count(*) AS n FROM "ues" GROUP BY 1 HAVING count(*) > 1`],
      ["années de même libellé", `SELECT lower(btrim("libelle")) AS cle, count(*) AS n FROM "annees_academiques" GROUP BY 1 HAVING count(*) > 1`],
      ["semestres de même libellé dans une année", `SELECT "anneeId" || ' / ' || lower(btrim("libelle")) AS cle, count(*) AS n FROM "semestres" GROUP BY "anneeId", lower(btrim("libelle")) HAVING count(*) > 1`],
      ["chapitres frères de même titre", `SELECT "ueId" || ' / ' || coalesce("parentId", '-') || ' / ' || lower(btrim("titre")) AS cle, count(*) AS n FROM "chapitres" GROUP BY "ueId", coalesce("parentId", ''), "parentId", lower(btrim("titre")) HAVING count(*) > 1`],
      ["identifiants de connexion identiques à la casse près", `SELECT lower("identifiant") AS cle, count(*) AS n FROM "utilisateurs" GROUP BY 1 HAVING count(*) > 1`],
      ["comptes partageant un numéro", `SELECT "contact" AS cle, count(*) AS n FROM "utilisateurs" WHERE "contact" IS NOT NULL GROUP BY 1 HAVING count(*) > 1`],
      ["parents partageant un numéro", `SELECT "contact" AS cle, count(*) AS n FROM "parents" GROUP BY 1 HAVING count(*) > 1`],
      ["étudiants inscrits deux fois la même année", `SELECT "etudiantId" || ' / ' || "anneeId" AS cle, count(*) AS n FROM "inscriptions" GROUP BY "etudiantId", "anneeId" HAVING count(*) > 1`],
      ["élections en double le même jour", `SELECT "classeId" || ' / ' || "anneeId" || ' / ' || "role" || ' / ' || "dateElection" AS cle, count(*) AS n FROM "bureaux_de_classe" GROUP BY "classeId", "anneeId", "role", "dateElection" HAVING count(*) > 1`],
      ["séances avec plusieurs fiches de cours", `SELECT "seanceId" AS cle, count(*) AS n FROM "fiches_de_cours" GROUP BY 1 HAVING count(*) > 1`],
      ["années qui se terminent avant de commencer", `SELECT "libelle" AS cle, 1 AS n FROM "annees_academiques" WHERE "dateFin" < "dateDebut"`],
      ["semestres qui se terminent avant de commencer", `SELECT "libelle" AS cle, 1 AS n FROM "semestres" WHERE "dateFin" < "dateDebut"`],
      ["créneaux qui se terminent avant de commencer", `SELECT "id" AS cle, 1 AS n FROM "emplois_du_temps" WHERE "heureFin" <= "heureDebut"`],
      ["séances qui se terminent avant de commencer", `SELECT "id" AS cle, 1 AS n FROM "seances" WHERE "heureFin" <= "heureDebut"`],
      ["années qui se chevauchent", `SELECT a."libelle" || ' / ' || b."libelle" AS cle, 1 AS n FROM "annees_academiques" a JOIN "annees_academiques" b ON a."id" < b."id" AND daterange(a."dateDebut", a."dateFin", '[]') && daterange(b."dateDebut", b."dateFin", '[]')`],
      ["libellés vides", `SELECT 'departements' AS cle, 1 AS n FROM "departements" WHERE btrim("nom") = '' UNION ALL SELECT 'classes', 1 FROM "classes" WHERE btrim("nom") = '' UNION ALL SELECT 'salles', 1 FROM "salles" WHERE btrim("nom") = '' UNION ALL SELECT 'ues', 1 FROM "ues" WHERE btrim("nom") = '' UNION ALL SELECT 'chapitres', 1 FROM "chapitres" WHERE btrim("titre") = ''`],
      ["capacités ou volumes horaires nuls", `SELECT 'salles' AS cle, 1 AS n FROM "salles" WHERE "capacite" <= 0 UNION ALL SELECT 'ues', 1 FROM "ues" WHERE "volumeHoraire" <= 0`],
      ["chapitres parents d'eux-mêmes", `SELECT "id" AS cle, 1 AS n FROM "chapitres" WHERE "parentId" = "id"`],
    ];
    const anomalies: string[] = [];
    for (const [libelle, requete] of verifications) {
      const lignes: { cle: string; n: string | number }[] = await queryRunner.query(requete);
      if (lignes.length) anomalies.push(`- ${libelle} : ${lignes.slice(0, 10).map((l) => `${l.cle}${Number(l.n) > 1 ? ` (×${l.n})` : ""}`).join(", ")}${lignes.length > 10 ? ` … (${lignes.length} au total)` : ""}`);
    }
    if (anomalies.length) {
      throw new Error(`Migration IntegriteDonnees interrompue, rien n'a été modifié. Données à corriger d'abord :\n${anomalies.join("\n")}`);
    }

    // Libellés uniques, casse et espaces ignorés.
    await queryRunner.query(`CREATE UNIQUE INDEX "UQ_departements_nom" ON "departements" (lower(btrim("nom")))`);
    await queryRunner.query(`CREATE UNIQUE INDEX "UQ_classes_nom" ON "classes" (lower(btrim("nom")))`);
    await queryRunner.query(`CREATE UNIQUE INDEX "UQ_salles_nom" ON "salles" (lower(btrim("nom")))`);
    await queryRunner.query(`CREATE UNIQUE INDEX "UQ_ues_nom" ON "ues" (lower(btrim("nom")))`);
    await queryRunner.query(`CREATE UNIQUE INDEX "UQ_annees_libelle" ON "annees_academiques" (lower(btrim("libelle")))`);
    await queryRunner.query(`CREATE UNIQUE INDEX "UQ_semestres_libelle" ON "semestres" ("anneeId", lower(btrim("libelle")))`);
    await queryRunner.query(`CREATE UNIQUE INDEX "UQ_chapitres_titre" ON "chapitres" ("ueId", coalesce("parentId", ''), lower(btrim("titre")))`);
    await queryRunner.query(`CREATE UNIQUE INDEX "UQ_utilisateurs_identifiant_ci" ON "utilisateurs" (lower("identifiant"))`);

    // Unicité métier.
    await queryRunner.query(`CREATE UNIQUE INDEX "UQ_utilisateurs_contact" ON "utilisateurs" ("contact") WHERE "contact" IS NOT NULL`);
    await queryRunner.query(`CREATE UNIQUE INDEX "UQ_parents_contact" ON "parents" ("contact")`);
    await queryRunner.query(`DROP INDEX "public"."IDX_a9ef99db2f3687293c1a5176ba"`);
    await queryRunner.query(`CREATE UNIQUE INDEX "IDX_a9ef99db2f3687293c1a5176ba" ON "inscriptions" ("etudiantId", "anneeId")`);
    await queryRunner.query(`CREATE UNIQUE INDEX "UQ_bureaux_election" ON "bureaux_de_classe" ("classeId", "anneeId", "role", "dateElection")`);
    await queryRunner.query(`CREATE UNIQUE INDEX "UQ_fiches_seance" ON "fiches_de_cours" ("seanceId")`);

    // Cohérence des valeurs.
    await queryRunner.query(`ALTER TABLE "departements" ADD CONSTRAINT "CHK_departements_nom" CHECK (btrim("nom") <> '')`);
    await queryRunner.query(`ALTER TABLE "classes" ADD CONSTRAINT "CHK_classes_nom" CHECK (btrim("nom") <> '')`);
    await queryRunner.query(`ALTER TABLE "salles" ADD CONSTRAINT "CHK_salles_nom" CHECK (btrim("nom") <> '')`);
    await queryRunner.query(`ALTER TABLE "salles" ADD CONSTRAINT "CHK_salles_capacite" CHECK ("capacite" > 0)`);
    await queryRunner.query(`ALTER TABLE "ues" ADD CONSTRAINT "CHK_ues_nom" CHECK (btrim("nom") <> '')`);
    await queryRunner.query(`ALTER TABLE "ues" ADD CONSTRAINT "CHK_ues_volume" CHECK ("volumeHoraire" > 0)`);
    await queryRunner.query(`ALTER TABLE "chapitres" ADD CONSTRAINT "CHK_chapitres_titre" CHECK (btrim("titre") <> '')`);
    await queryRunner.query(`ALTER TABLE "chapitres" ADD CONSTRAINT "CHK_chapitres_parent" CHECK ("parentId" IS NULL OR "parentId" <> "id")`);
    await queryRunner.query(`ALTER TABLE "annees_academiques" ADD CONSTRAINT "CHK_annees_dates" CHECK ("dateFin" >= "dateDebut")`);
    await queryRunner.query(`ALTER TABLE "semestres" ADD CONSTRAINT "CHK_semestres_dates" CHECK ("dateFin" >= "dateDebut")`);
    await queryRunner.query(`ALTER TABLE "emplois_du_temps" ADD CONSTRAINT "CHK_creneaux_heures" CHECK ("heureFin" > "heureDebut")`);
    await queryRunner.query(`ALTER TABLE "seances" ADD CONSTRAINT "CHK_seances_heures" CHECK ("heureFin" > "heureDebut")`);
    await queryRunner.query(`ALTER TABLE "annees_academiques" ADD CONSTRAINT "EXCL_annees_periode" EXCLUDE USING gist (daterange("dateDebut", "dateFin", '[]') WITH &&)`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "annees_academiques" DROP CONSTRAINT "EXCL_annees_periode"`);
    await queryRunner.query(`ALTER TABLE "seances" DROP CONSTRAINT "CHK_seances_heures"`);
    await queryRunner.query(`ALTER TABLE "emplois_du_temps" DROP CONSTRAINT "CHK_creneaux_heures"`);
    await queryRunner.query(`ALTER TABLE "semestres" DROP CONSTRAINT "CHK_semestres_dates"`);
    await queryRunner.query(`ALTER TABLE "annees_academiques" DROP CONSTRAINT "CHK_annees_dates"`);
    await queryRunner.query(`ALTER TABLE "chapitres" DROP CONSTRAINT "CHK_chapitres_parent"`);
    await queryRunner.query(`ALTER TABLE "chapitres" DROP CONSTRAINT "CHK_chapitres_titre"`);
    await queryRunner.query(`ALTER TABLE "ues" DROP CONSTRAINT "CHK_ues_volume"`);
    await queryRunner.query(`ALTER TABLE "ues" DROP CONSTRAINT "CHK_ues_nom"`);
    await queryRunner.query(`ALTER TABLE "salles" DROP CONSTRAINT "CHK_salles_capacite"`);
    await queryRunner.query(`ALTER TABLE "salles" DROP CONSTRAINT "CHK_salles_nom"`);
    await queryRunner.query(`ALTER TABLE "classes" DROP CONSTRAINT "CHK_classes_nom"`);
    await queryRunner.query(`ALTER TABLE "departements" DROP CONSTRAINT "CHK_departements_nom"`);
    await queryRunner.query(`DROP INDEX "public"."UQ_fiches_seance"`);
    await queryRunner.query(`DROP INDEX "public"."UQ_bureaux_election"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_a9ef99db2f3687293c1a5176ba"`);
    await queryRunner.query(`CREATE INDEX "IDX_a9ef99db2f3687293c1a5176ba" ON "inscriptions" ("etudiantId", "anneeId")`);
    await queryRunner.query(`DROP INDEX "public"."UQ_parents_contact"`);
    await queryRunner.query(`DROP INDEX "public"."UQ_utilisateurs_contact"`);
    await queryRunner.query(`DROP INDEX "public"."UQ_utilisateurs_identifiant_ci"`);
    await queryRunner.query(`DROP INDEX "public"."UQ_chapitres_titre"`);
    await queryRunner.query(`DROP INDEX "public"."UQ_semestres_libelle"`);
    await queryRunner.query(`DROP INDEX "public"."UQ_annees_libelle"`);
    await queryRunner.query(`DROP INDEX "public"."UQ_ues_nom"`);
    await queryRunner.query(`DROP INDEX "public"."UQ_salles_nom"`);
    await queryRunner.query(`DROP INDEX "public"."UQ_classes_nom"`);
    await queryRunner.query(`DROP INDEX "public"."UQ_departements_nom"`);
  }
}
