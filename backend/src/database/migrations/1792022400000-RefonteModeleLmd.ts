import { MigrationInterface, QueryRunner } from "typeorm";

/**
 * Refonte du modèle sur la conception du mémoire (structure LMD, contenus notionnels, mandat du bureau).
 *
 * Structure : cycles → filières → parcours (niveaux couverts) ; catalogue fixe des niveaux (« niv_L1 » Licence 1 …
 * « niv_M2 » Master 2) et des semestres (« sem_S1 » … « sem_S10 ») ; une année tient ses semestres datés
 * (`semestres_annees`). Une UE relève d'un parcours, d'une année et d'un seul semestre ; un ECUE appartient à une UE
 * et se déroule dans le semestre de son UE (le créneau ne porte plus de semestre). Les chapitres deviennent les
 * contenus notionnels de l'ECUE ; une fiche cite les contenus traités par des lignes « • titre ». Le bureau désigne
 * une inscription ; la fiche est rédigée au titre d'un mandat (bureau), et sa signature revient au titulaire en
 * exercice (plus de `signataireId`). Le report de séance, les départements et les événements académiques
 * (congés, examens) disparaissent.
 *
 * Conversion des données existantes, sans rien perdre en silence :
 *   - une filière par libellé de filière des classes et par cycle (licence si le niveau commence par L, sinon
 *     master), un parcours par filière qui couvre tous les niveaux du cycle ;
 *   - les anciens semestres (par année et par cycle, ordre 1 ou 2) donnent les semestres datés de l'année pour
 *     chaque niveau du cycle : numéro = (ordre du niveau - 1) × 2 + ordre ;
 *   - chaque ECUE sans UE reçoit une UE de même code et de même nom, dans le parcours et l'année de ses créneaux,
 *     au semestre de son ancien `semestreLmd` ;
 *   - les lignes « • titre » des chapitres cochés sont placées en tête du contenu traité de chaque fiche ;
 *   - le rédacteur d'une fiche devient le mandat (bureau) qu'il exerçait dans la classe à la date de la séance ;
 *   - une séance « reportée » devient « annulée ».
 * La migration s'arrête (et tout est annulé) si une donnée ne trouve pas sa place.
 *
 * Irréversible : pour revenir en arrière, restaurer la sauvegarde faite avant la migration.
 */
export class RefonteModeleLmd1792022400000 implements MigrationInterface {
  name = "RefonteModeleLmd1792022400000";

  public async up(q: QueryRunner): Promise<void> {
    const nombre = async (sql: string): Promise<number> => Number((await q.query(sql))[0]?.n ?? 0);
    const exiger = async (sql: string, message: string) => {
      const n = await nombre(sql);
      if (n > 0) throw new Error(`${message} (${n} ligne${n > 1 ? "s" : ""}).`);
    };

    // Toutes les tables touchées sont verrouillées d'emblée, en une fois : l'application en ligne attend la fin de la
    // migration au lieu de croiser ses verrous avec les nôtres (interblocage).
    await q.query(`SET LOCAL lock_timeout = '60s'`);
    await q.query(`LOCK TABLE "utilisateurs", "departements", "annees_academiques", "semestres", "classes", "inscriptions",
      "bureaux_de_classe", "unites_enseignement", "ues", "chapitres", "emplois_du_temps", "seances", "presences",
      "fiches_de_cours", "fiches_chapitres", "evenements_academiques" IN ACCESS EXCLUSIVE MODE`);

    // ---------------------------------------------------------------- nouvelles tables
    await q.query(`CREATE TABLE "cycles" ("id" text NOT NULL, "nom" text NOT NULL, CONSTRAINT "CHK_cycles_nom" CHECK (btrim("nom") <> ''), CONSTRAINT "PK_52e5eeb9c7c6e4ad1aed657967a" PRIMARY KEY ("id"))`);
    await q.query(`CREATE UNIQUE INDEX "UQ_cycles_nom" ON "cycles" ("nom")`);
    await q.query(`CREATE TABLE "filieres" ("id" text NOT NULL, "nom" text NOT NULL, "code" text NOT NULL, "cycleId" text NOT NULL, CONSTRAINT "CHK_filieres_nom" CHECK (btrim("nom") <> ''), CONSTRAINT "PK_3d799060d5ff97fcdb46b25c507" PRIMARY KEY ("id"))`);
    await q.query(`CREATE INDEX "IDX_466bf85d603158abf97137cb55" ON "filieres" ("cycleId")`);
    await q.query(`CREATE UNIQUE INDEX "UQ_filieres_code" ON "filieres" ("code")`);
    await q.query(`CREATE UNIQUE INDEX "UQ_filieres_nom" ON "filieres" ("nom")`);
    await q.query(`CREATE TABLE "niveaux" ("id" text NOT NULL, "libelle" text NOT NULL, "ordre" integer NOT NULL, CONSTRAINT "PK_ff3a5c7e0ba1467c4c04f8ffec8" PRIMARY KEY ("id"))`);
    await q.query(`CREATE UNIQUE INDEX "UQ_niveaux_libelle" ON "niveaux" ("libelle")`);
    await q.query(`CREATE TABLE "parcours_niveaux" ("parcoursId" text NOT NULL, "niveauId" text NOT NULL, CONSTRAINT "PK_9f586de46f9837dd5da190386ed" PRIMARY KEY ("parcoursId", "niveauId"))`);
    await q.query(`CREATE TABLE "parcours" ("id" text NOT NULL, "nom" text NOT NULL, "troncCommun" boolean NOT NULL DEFAULT false, "filiereId" text NOT NULL, CONSTRAINT "CHK_parcours_nom" CHECK (btrim("nom") <> ''), CONSTRAINT "PK_00109816d3aa823b73fbae38a30" PRIMARY KEY ("id"))`);
    await q.query(`CREATE INDEX "IDX_e7ef1a2f786f7d3e4a202f48a2" ON "parcours" ("filiereId")`);
    await q.query(`CREATE UNIQUE INDEX "UQ_parcours_filiere_nom" ON "parcours" ("filiereId", "nom")`);
    await q.query(`CREATE TABLE "contenus_notionnels" ("id" text NOT NULL, "ecueId" text NOT NULL, "titre" text NOT NULL, "objectifPedagogique" text NOT NULL, "ordre" integer NOT NULL, CONSTRAINT "CHK_contenus_notionnels_titre" CHECK (btrim("titre") <> ''), CONSTRAINT "PK_7e2b4824b14cfb4ad5cab6ce72b" PRIMARY KEY ("id"))`);
    await q.query(`CREATE INDEX "IDX_fabf99426c3e739213ac579457" ON "contenus_notionnels" ("ecueId")`);
    await q.query(`CREATE UNIQUE INDEX "UQ_contenus_notionnels_titre" ON "contenus_notionnels" ("ecueId", "titre")`);
    await q.query(`CREATE TABLE "semestres_annees" ("id" text NOT NULL, "anneeId" text NOT NULL, "semestreId" text NOT NULL, "dateDebut" date NOT NULL, "dateFin" date NOT NULL, CONSTRAINT "CHK_semestres_annees_dates" CHECK ("dateFin" >= "dateDebut"), CONSTRAINT "PK_d40d2e46094d29813cd010f3123" PRIMARY KEY ("id"))`);
    await q.query(`CREATE INDEX "IDX_162d251eede8420016aa44974c" ON "semestres_annees" ("anneeId")`);
    await q.query(`CREATE INDEX "IDX_b6fec426c768aaf853e290a1ae" ON "semestres_annees" ("semestreId")`);
    await q.query(`CREATE UNIQUE INDEX "UQ_semestres_annees_annee_semestre" ON "semestres_annees" ("anneeId", "semestreId")`);

    // ---------------------------------------------------------------- catalogue des niveaux
    await q.query(`INSERT INTO "niveaux" ("id", "libelle", "ordre") VALUES
      ('niv_L1', 'Licence 1', 1), ('niv_L2', 'Licence 2', 2), ('niv_L3', 'Licence 3', 3), ('niv_M1', 'Master 1', 4), ('niv_M2', 'Master 2', 5)`);

    // ---------------------------------------------------------------- cycles, filières, parcours (depuis les classes)
    await q.query(`CREATE TEMP TABLE "_cls" ON COMMIT DROP AS
      SELECT c."id", btrim(c."filiere") AS "filiere", 'niv_' || c."niveau"::text AS "niveauId",
             CASE WHEN c."niveau"::text LIKE 'M%' THEN 'master' ELSE 'licence' END AS "cycle", d."code" AS "depCode"
      FROM "classes" c LEFT JOIN "departements" d ON d."id" = c."departementId"`);
    await q.query(`INSERT INTO "cycles" ("id", "nom")
      SELECT DISTINCT 'cyc_' || "cycle", CASE "cycle" WHEN 'master' THEN 'Master' ELSE 'Licence' END FROM "_cls"`);
    await q.query(`CREATE TEMP TABLE "_fil" ON COMMIT DROP AS
      SELECT "filiere", "cycle", MIN("depCode") AS "depCode",
             COUNT(*) OVER (PARTITION BY "filiere") AS "nbCycles",
             'fil_' || substr(md5("filiere" || '|' || "cycle"), 1, 12) AS "id",
             'par_' || substr(md5("filiere" || '|' || "cycle"), 1, 12) AS "parcoursId"
      FROM "_cls" GROUP BY "filiere", "cycle"`);
    // Une même filière suivie en licence et en master donne deux filières (une par cycle), distinguées par le cycle.
    await q.query(`INSERT INTO "filieres" ("id", "nom", "code", "cycleId")
      SELECT f."id",
             CASE WHEN f."nbCycles" > 1 THEN f."filiere" || ' (' || CASE f."cycle" WHEN 'master' THEN 'Master' ELSE 'Licence' END || ')' ELSE f."filiere" END,
             COALESCE(f."depCode", upper(left(regexp_replace(f."filiere", '[^[:alpha:]]', '', 'g'), 4)))
               || CASE WHEN f."nbCycles" > 1 AND f."cycle" = 'master' THEN '-M' ELSE '' END
               || CASE WHEN COUNT(*) OVER (PARTITION BY COALESCE(f."depCode", f."filiere"), f."cycle") > 1
                       THEN '-' || ROW_NUMBER() OVER (PARTITION BY COALESCE(f."depCode", f."filiere"), f."cycle" ORDER BY f."filiere") ELSE '' END,
             'cyc_' || f."cycle"
      FROM "_fil" f`);
    await q.query(`INSERT INTO "parcours" ("id", "nom", "troncCommun", "filiereId") SELECT "parcoursId", "filiere", false, "id" FROM "_fil"`);
    await q.query(`INSERT INTO "parcours_niveaux" ("parcoursId", "niveauId")
      SELECT f."parcoursId", n."id" FROM "_fil" f JOIN "niveaux" n ON (f."cycle" = 'licence' AND n."ordre" <= 3) OR (f."cycle" = 'master' AND n."ordre" >= 4)`);

    // ---------------------------------------------------------------- classes
    await q.query(`ALTER TABLE "classes" ADD "parcoursId" text`);
    await q.query(`ALTER TABLE "classes" ADD "niveauId" text`);
    await q.query(`UPDATE "classes" c SET "parcoursId" = f."parcoursId", "niveauId" = k."niveauId"
      FROM "_cls" k JOIN "_fil" f ON f."filiere" = k."filiere" AND f."cycle" = k."cycle" WHERE k."id" = c."id"`);

    // ---------------------------------------------------------------- semestres : catalogue + semestres datés de l'année
    await q.query(`ALTER TABLE "emplois_du_temps" DROP CONSTRAINT IF EXISTS "FK_45b25f2be6124bcfecc88e3c46f"`);
    await q.query(`ALTER TABLE "semestres" DROP CONSTRAINT IF EXISTS "FK_d6de0248d11f02fb59e83fc932c"`);
    await q.query(`CREATE TEMP TABLE "_sem" ON COMMIT DROP AS SELECT "id", "anneeId", "cycle"::text AS "cycle", "ordre", "dateDebut", "dateFin" FROM "semestres"`);
    await q.query(`INSERT INTO "semestres_annees" ("id", "anneeId", "semestreId", "dateDebut", "dateFin")
      SELECT DISTINCT ON (s."anneeId", (n."ordre" - 1) * 2 + s."ordre")
             'sma_' || substr(md5(s."anneeId" || '|' || ((n."ordre" - 1) * 2 + s."ordre")), 1, 12), s."anneeId",
             'sem_S' || ((n."ordre" - 1) * 2 + s."ordre"), s."dateDebut", s."dateFin"
      FROM "_sem" s JOIN "niveaux" n ON (s."cycle" = 'licence' AND n."ordre" <= 3) OR (s."cycle" = 'master' AND n."ordre" >= 4)
      ORDER BY s."anneeId", (n."ordre" - 1) * 2 + s."ordre", s."dateDebut"`);
    // Une année contient tous ses semestres : elle s'étend au besoin jusqu'au dernier (le master finit plus tard).
    await q.query(`UPDATE "annees_academiques" a SET "dateDebut" = LEAST(a."dateDebut", x."debut"), "dateFin" = GREATEST(a."dateFin", x."fin")
      FROM (SELECT "anneeId", MIN("dateDebut") AS "debut", MAX("dateFin") AS "fin" FROM "semestres_annees" GROUP BY "anneeId") x WHERE x."anneeId" = a."id"`);
    await q.query(`DELETE FROM "semestres"`);
    await q.query(`DROP INDEX IF EXISTS "public"."IDX_d6de0248d11f02fb59e83fc932"`);
    await q.query(`DROP INDEX IF EXISTS "public"."IDX_semestres_annee_cycle_ordre"`);
    await q.query(`DROP INDEX IF EXISTS "public"."UQ_semestres_libelle"`);
    await q.query(`ALTER TABLE "semestres" DROP CONSTRAINT IF EXISTS "CHK_semestres_dates"`);
    for (const col of ["dateDebut", "dateFin", "ordre", "cycle", "anneeId", "libelle"]) await q.query(`ALTER TABLE "semestres" DROP COLUMN "${col}"`);
    await q.query(`DROP TYPE "public"."cycle"`);
    await q.query(`ALTER TABLE "semestres" ADD "numero" integer NOT NULL`);
    await q.query(`CREATE TYPE "public"."type_semestre" AS ENUM('impair', 'pair')`);
    await q.query(`ALTER TABLE "semestres" ADD "type" "public"."type_semestre" NOT NULL`);
    await q.query(`ALTER TABLE "semestres" ADD "niveauId" text NOT NULL`);
    await q.query(`INSERT INTO "semestres" ("id", "numero", "type", "niveauId")
      SELECT 'sem_S' || g, g, CASE WHEN g % 2 = 1 THEN 'impair' ELSE 'pair' END::"public"."type_semestre",
             (SELECT "id" FROM "niveaux" WHERE "ordre" = (g + 1) / 2)
      FROM generate_series(1, 10) g`);

    // ---------------------------------------------------------------- UE (unites_enseignement) et ECUE (ues)
    await q.query(`ALTER TABLE "unites_enseignement" ADD "parcoursId" text`);
    await q.query(`ALTER TABLE "unites_enseignement" ADD "anneeId" text`);
    await q.query(`ALTER TABLE "unites_enseignement" ADD "semestreId" text`);
    // Parcours, année et semestre de chaque ECUE : ceux de ses créneaux (le plus fréquent), sinon déduits.
    await q.query(`CREATE TEMP TABLE "_ecue" ON COMMIT DROP AS
      WITH vus AS (
        SELECT e."ueId", c."parcoursId", s."anneeId", n."ordre" AS "ordreNiveau", s."ordre", COUNT(*) AS "nb"
        FROM "emplois_du_temps" e JOIN "classes" c ON c."id" = e."classeId" JOIN "_sem" s ON s."id" = e."semestreId"
        JOIN "niveaux" n ON n."id" = c."niveauId"
        GROUP BY 1, 2, 3, 4, 5
      ), choisi AS (
        SELECT DISTINCT ON ("ueId") * FROM vus ORDER BY "ueId", "nb" DESC, "anneeId" DESC
      )
      SELECT u."id" AS "ueId", u."code", u."nom", u."uniteId", u."departementId",
             ch."parcoursId", ch."anneeId",
             COALESCE('sem_S' || u."semestreLmd", 'sem_S' || ((ch."ordreNiveau" - 1) * 2 + ch."ordre")) AS "semestreId"
      FROM "ues" u LEFT JOIN choisi ch ON ch."ueId" = u."id"`);
    // ECUE sans créneau : l'année la plus récente, un parcours qui couvre le niveau du semestre (de préférence de
    // la filière du même département), et à défaut de semestre le premier du parcours.
    await q.query(`UPDATE "_ecue" SET "anneeId" = (SELECT "id" FROM "annees_academiques" ORDER BY "dateDebut" DESC LIMIT 1) WHERE "anneeId" IS NULL`);
    await q.query(`UPDATE "_ecue" x SET "parcoursId" = (
        SELECT p."id" FROM "parcours" p
        JOIN "parcours_niveaux" pn ON pn."parcoursId" = p."id"
        JOIN "filieres" f ON f."id" = p."filiereId"
        LEFT JOIN "departements" d ON d."id" = x."departementId"
        WHERE x."semestreId" IS NULL OR pn."niveauId" = (SELECT "niveauId" FROM "semestres" WHERE "id" = x."semestreId")
        ORDER BY (f."code" LIKE COALESCE(d."code", '') || '%') DESC, p."nom" LIMIT 1)
      WHERE x."parcoursId" IS NULL`);
    await q.query(`UPDATE "_ecue" x SET "semestreId" = (
        SELECT s."id" FROM "parcours_niveaux" pn JOIN "semestres" s ON s."niveauId" = pn."niveauId"
        WHERE pn."parcoursId" = x."parcoursId" ORDER BY s."numero" LIMIT 1)
      WHERE x."semestreId" IS NULL`);
    await exiger(`SELECT COUNT(*) AS n FROM "_ecue" WHERE "parcoursId" IS NULL OR "anneeId" IS NULL OR "semestreId" IS NULL`,
      "Des ECUE n'ont ni créneau ni parcours possible pour leur UE : créez d'abord une classe et une année");
    // UE déjà saisies : parcours, année et semestre de leur premier ECUE ; une UE sans ECUE est retirée.
    await q.query(`UPDATE "unites_enseignement" un SET "parcoursId" = x."parcoursId", "anneeId" = x."anneeId", "semestreId" = x."semestreId"
      FROM (SELECT DISTINCT ON ("uniteId") * FROM "_ecue" WHERE "uniteId" IS NOT NULL ORDER BY "uniteId", "code") x WHERE x."uniteId" = un."id"`);
    await q.query(`DELETE FROM "unites_enseignement" WHERE "parcoursId" IS NULL`);
    await q.query(`INSERT INTO "unites_enseignement" ("id", "code", "nom", "parcoursId", "anneeId", "semestreId", "departementId")
      SELECT 'uni_' || substr(md5(x."ueId"), 1, 12), x."code", x."nom", x."parcoursId", x."anneeId", x."semestreId", x."departementId"
      FROM "_ecue" x WHERE x."uniteId" IS NULL`);
    await q.query(`UPDATE "ues" u SET "uniteId" = 'uni_' || substr(md5(u."id"), 1, 12) WHERE u."uniteId" IS NULL`);

    // ---------------------------------------------------------------- contenus notionnels (depuis les chapitres)
    await q.query(`CREATE TEMP TABLE "_cnt" ON COMMIT DROP AS
      WITH ordonnes AS (
        SELECT c."id", c."ueId", btrim(c."titre") AS "titre", COALESCE(c."objectifPedagogique", '') AS "objectif",
               ROW_NUMBER() OVER (PARTITION BY c."ueId" ORDER BY COALESCE(p."ordre", c."ordre"), (c."parentId" IS NOT NULL), c."ordre", c."id") AS "ordre"
        FROM "chapitres" c LEFT JOIN "chapitres" p ON p."id" = c."parentId"
      )
      SELECT o."id", o."ueId", o."objectif", o."ordre",
             o."titre" || CASE WHEN ROW_NUMBER() OVER (PARTITION BY o."ueId", lower(o."titre") ORDER BY o."ordre") > 1
                               THEN ' (' || ROW_NUMBER() OVER (PARTITION BY o."ueId", lower(o."titre") ORDER BY o."ordre") || ')' ELSE '' END AS "titre"
      FROM ordonnes o`);
    await q.query(`INSERT INTO "contenus_notionnels" ("id", "ecueId", "titre", "objectifPedagogique", "ordre") SELECT "id", "ueId", "titre", "objectif", "ordre" FROM "_cnt"`);
    // Les chapitres cochés d'une fiche deviennent des lignes « • titre », en tête de son contenu traité.
    await q.query(`UPDATE "fiches_de_cours" f SET "contenuTraite" = x."lignes" || CASE WHEN btrim(f."contenuTraite") <> '' THEN E'\\n' || f."contenuTraite" ELSE '' END
      FROM (SELECT fc."fiche_id", string_agg('• ' || k."titre", E'\\n' ORDER BY k."ordre") AS "lignes"
            FROM "fiches_chapitres" fc JOIN "_cnt" k ON k."id" = fc."chapitre_id" GROUP BY fc."fiche_id") x
      WHERE x."fiche_id" = f."id"`);

    // ---------------------------------------------------------------- bureau : mandat porté par l'inscription
    await q.query(`ALTER TABLE "bureaux_de_classe" ADD "inscriptionId" text`);
    await q.query(`UPDATE "bureaux_de_classe" b SET "inscriptionId" = i."id"
      FROM "inscriptions" i WHERE i."etudiantId" = b."etudiantId" AND i."anneeId" = b."anneeId"`);
    await exiger(`SELECT COUNT(*) AS n FROM "bureaux_de_classe" WHERE "inscriptionId" IS NULL`,
      "Des membres du bureau n'ont pas d'inscription pour l'année de leur élection");
    // Rédacteur d'une fiche : le mandat que l'étudiant exerçait dans la classe à la date de la séance.
    await q.query(`ALTER TABLE "fiches_de_cours" DROP CONSTRAINT IF EXISTS "FK_ce393c7a30d80c614b9220f8c49"`);
    await q.query(`UPDATE "fiches_de_cours" f SET "redacteurId" = (
        SELECT b."id" FROM "bureaux_de_classe" b
        JOIN "seances" s ON s."id" = f."seanceId" JOIN "emplois_du_temps" e ON e."id" = s."emploiDuTempsId"
        WHERE b."etudiantId" = f."redacteurId"
        ORDER BY (b."classeId" = e."classeId") DESC, (b."dateElection" <= s."date") DESC, b."dateElection" DESC LIMIT 1)
      WHERE NOT EXISTS (SELECT 1 FROM "bureaux_de_classe" b WHERE b."id" = f."redacteurId")`);
    await exiger(`SELECT COUNT(*) AS n FROM "fiches_de_cours" f WHERE f."redacteurId" IS NULL OR NOT EXISTS (SELECT 1 FROM "bureaux_de_classe" b WHERE b."id" = f."redacteurId")`,
      "Des fiches ont un rédacteur qui n'a jamais été membre du bureau");

    // ---------------------------------------------------------------- séances : plus de report
    await q.query(`UPDATE "seances" SET "statut" = 'annulee' WHERE "statut"::text = 'reportee'`);
    await q.query(`ALTER TABLE "seances" DROP CONSTRAINT IF EXISTS "FK_dc54b03731cd6b7746e9683c078"`);
    await q.query(`ALTER TABLE "seances" DROP COLUMN "reportDeId"`);
    await q.query(`ALTER TYPE "public"."statut_seance" RENAME TO "statut_seance_old"`);
    await q.query(`CREATE TYPE "public"."statut_seance" AS ENUM('prevue', 'en_cours', 'effectuee', 'annulee')`);
    await q.query(`ALTER TABLE "seances" ALTER COLUMN "statut" DROP DEFAULT`);
    await q.query(`ALTER TABLE "seances" ALTER COLUMN "statut" TYPE "public"."statut_seance" USING "statut"::"text"::"public"."statut_seance"`);
    await q.query(`ALTER TABLE "seances" ALTER COLUMN "statut" SET DEFAULT 'prevue'`);
    await q.query(`DROP TYPE "public"."statut_seance_old"`);

    // ---------------------------------------------------------------- retraits
    for (const fk of [
      `"utilisateurs" DROP CONSTRAINT IF EXISTS "FK_0b1103c78bfc7cccd3858ee2f32"`,
      `"classes" DROP CONSTRAINT IF EXISTS "FK_65f6f89281b5d5f3f7ff76fc4db"`,
      `"bureaux_de_classe" DROP CONSTRAINT IF EXISTS "FK_762a6488e53d004f970f15f789b"`,
      `"bureaux_de_classe" DROP CONSTRAINT IF EXISTS "FK_51a85942f1361f1793c2142801a"`,
      `"bureaux_de_classe" DROP CONSTRAINT IF EXISTS "FK_217745c42177bb88e0a42553e2e"`,
      `"unites_enseignement" DROP CONSTRAINT IF EXISTS "FK_d9fa038ce675e121064b42b5c36"`,
      `"ues" DROP CONSTRAINT IF EXISTS "FK_89ce5a4a69239f6f0badf44111d"`,
      `"ues" DROP CONSTRAINT IF EXISTS "FK_42d55eda942cd880fcf187549c3"`,
      `"fiches_de_cours" DROP CONSTRAINT IF EXISTS "FK_94c985709dfe990c4b67b56ca35"`,
      `"ues" DROP CONSTRAINT IF EXISTS "CHK_ues_semestre_lmd"`,
    ]) await q.query(`ALTER TABLE ${fk}`);
    for (const idx of [
      "IDX_65f6f89281b5d5f3f7ff76fc4d", "IDX_217745c42177bb88e0a42553e2", "IDX_51a85942f1361f1793c2142801", "IDX_762a6488e53d004f970f15f789",
      "IDX_223074d522d31c68492e958bab", "UQ_bureaux_election", "IDX_a4444daa086abd85348581cc0e", "IDX_d9fa038ce675e121064b42b5c3",
      "IDX_715a786557e37a40a261dca085", "IDX_89ce5a4a69239f6f0badf44111", "IDX_45b25f2be6124bcfecc88e3c46", "IDX_b3e4a8c6a2a744ccaea328f7de",
    ]) await q.query(`DROP INDEX IF EXISTS "public"."${idx}"`);
    await q.query(`ALTER TABLE "utilisateurs" DROP COLUMN "departementId"`);
    await q.query(`ALTER TABLE "classes" DROP COLUMN "niveau"`);
    await q.query(`DROP TYPE "public"."niveau"`);
    await q.query(`ALTER TABLE "classes" DROP COLUMN "filiere"`);
    await q.query(`ALTER TABLE "classes" DROP COLUMN "departementId"`);
    await q.query(`ALTER TABLE "bureaux_de_classe" DROP COLUMN "classeId"`);
    await q.query(`ALTER TABLE "bureaux_de_classe" DROP COLUMN "anneeId"`);
    await q.query(`ALTER TABLE "bureaux_de_classe" DROP COLUMN "etudiantId"`);
    await q.query(`ALTER TABLE "unites_enseignement" DROP COLUMN "departementId"`);
    await q.query(`ALTER TABLE "ues" DROP COLUMN "semestreLmd"`);
    await q.query(`ALTER TABLE "ues" DROP COLUMN "departementId"`);
    await q.query(`ALTER TABLE "emplois_du_temps" DROP COLUMN "semestreId"`);
    await q.query(`ALTER TABLE "fiches_de_cours" DROP COLUMN "signataireId"`);
    await q.query(`DROP TABLE "fiches_chapitres"`);
    await q.query(`DROP TABLE "chapitres"`);
    await q.query(`DROP TABLE "departements"`);
    // Le calendrier se limite aux années et à leurs semestres datés : plus d'événements académiques.
    await q.query(`DROP TABLE "evenements_academiques"`);
    await q.query(`DROP TYPE IF EXISTS "public"."type_evenement_academique"`);
    await q.query(`DROP TYPE IF EXISTS "public"."parite_semestre"`);

    // ---------------------------------------------------------------- colonnes obligatoires, index et clés étrangères
    await q.query(`ALTER TABLE "classes" ALTER COLUMN "parcoursId" SET NOT NULL`);
    await q.query(`ALTER TABLE "classes" ALTER COLUMN "niveauId" SET NOT NULL`);
    await q.query(`ALTER TABLE "bureaux_de_classe" ALTER COLUMN "inscriptionId" SET NOT NULL`);
    await q.query(`ALTER TABLE "unites_enseignement" ALTER COLUMN "parcoursId" SET NOT NULL`);
    await q.query(`ALTER TABLE "unites_enseignement" ALTER COLUMN "anneeId" SET NOT NULL`);
    await q.query(`ALTER TABLE "unites_enseignement" ALTER COLUMN "semestreId" SET NOT NULL`);
    await q.query(`ALTER TABLE "ues" ALTER COLUMN "uniteId" SET NOT NULL`);

    await q.query(`CREATE INDEX "IDX_104a5122b835fede97a1d2f96a" ON "classes" ("parcoursId")`);
    await q.query(`CREATE INDEX "IDX_1ac2df5bfacc8b5e3f498ebfc0" ON "classes" ("niveauId")`);
    await q.query(`CREATE INDEX "IDX_acb212d03f12a88a1685329eeb" ON "bureaux_de_classe" ("inscriptionId")`);
    await q.query(`CREATE UNIQUE INDEX "UQ_bureaux_election" ON "bureaux_de_classe" ("inscriptionId", "role", "dateElection")`);
    await q.query(`CREATE INDEX "IDX_8cd82399a5f616bf86af87f6ed" ON "semestres" ("niveauId")`);
    await q.query(`CREATE UNIQUE INDEX "UQ_semestres_numero" ON "semestres" ("numero")`);
    await q.query(`CREATE INDEX "IDX_e396722d3fe7f4c1c3adcff5fc" ON "unites_enseignement" ("parcoursId")`);
    await q.query(`CREATE INDEX "IDX_639e6c189b6700371e960a0f50" ON "unites_enseignement" ("anneeId")`);
    await q.query(`CREATE INDEX "IDX_dce6f15d7c7235b6f93d9f2e8c" ON "unites_enseignement" ("semestreId")`);
    await q.query(`CREATE UNIQUE INDEX "UQ_unites_enseignement_nom_annee" ON "unites_enseignement" ("nom", "anneeId")`);
    await q.query(`CREATE UNIQUE INDEX "UQ_unites_enseignement_code_annee" ON "unites_enseignement" ("code", "anneeId")`);
    await q.query(`CREATE UNIQUE INDEX "UQ_ues_unite_nom" ON "ues" ("uniteId", "nom")`);
    await q.query(`CREATE UNIQUE INDEX "UQ_ues_unite_code" ON "ues" ("uniteId", "code")`);
    await q.query(`CREATE INDEX "IDX_8c8a4f9904a3913fe2f1e0afd9" ON "emplois_du_temps" ("jour")`);
    await q.query(`CREATE INDEX "IDX_ce393c7a30d80c614b9220f8c4" ON "fiches_de_cours" ("redacteurId")`);

    for (const fk of [
      `"filieres" ADD CONSTRAINT "FK_466bf85d603158abf97137cb551" FOREIGN KEY ("cycleId") REFERENCES "cycles"("id") ON DELETE RESTRICT`,
      `"parcours_niveaux" ADD CONSTRAINT "FK_5e465ee45fd8cf3c85615feaa76" FOREIGN KEY ("parcoursId") REFERENCES "parcours"("id") ON DELETE CASCADE`,
      `"parcours_niveaux" ADD CONSTRAINT "FK_363d33dec69fecdb24f87f23c8b" FOREIGN KEY ("niveauId") REFERENCES "niveaux"("id") ON DELETE CASCADE`,
      `"parcours" ADD CONSTRAINT "FK_e7ef1a2f786f7d3e4a202f48a2d" FOREIGN KEY ("filiereId") REFERENCES "filieres"("id") ON DELETE RESTRICT`,
      `"classes" ADD CONSTRAINT "FK_104a5122b835fede97a1d2f96a0" FOREIGN KEY ("parcoursId") REFERENCES "parcours"("id") ON DELETE RESTRICT`,
      `"classes" ADD CONSTRAINT "FK_1ac2df5bfacc8b5e3f498ebfc0e" FOREIGN KEY ("niveauId") REFERENCES "niveaux"("id") ON DELETE RESTRICT`,
      `"bureaux_de_classe" ADD CONSTRAINT "FK_acb212d03f12a88a1685329eebf" FOREIGN KEY ("inscriptionId") REFERENCES "inscriptions"("id") ON DELETE RESTRICT`,
      `"semestres" ADD CONSTRAINT "FK_8cd82399a5f616bf86af87f6ed7" FOREIGN KEY ("niveauId") REFERENCES "niveaux"("id") ON DELETE RESTRICT`,
      `"unites_enseignement" ADD CONSTRAINT "FK_e396722d3fe7f4c1c3adcff5fc6" FOREIGN KEY ("parcoursId") REFERENCES "parcours"("id") ON DELETE RESTRICT`,
      `"unites_enseignement" ADD CONSTRAINT "FK_639e6c189b6700371e960a0f502" FOREIGN KEY ("anneeId") REFERENCES "annees_academiques"("id") ON DELETE RESTRICT`,
      `"unites_enseignement" ADD CONSTRAINT "FK_dce6f15d7c7235b6f93d9f2e8c4" FOREIGN KEY ("semestreId") REFERENCES "semestres"("id") ON DELETE RESTRICT`,
      `"ues" ADD CONSTRAINT "FK_42d55eda942cd880fcf187549c3" FOREIGN KEY ("uniteId") REFERENCES "unites_enseignement"("id") ON DELETE RESTRICT`,
      `"contenus_notionnels" ADD CONSTRAINT "FK_fabf99426c3e739213ac5794573" FOREIGN KEY ("ecueId") REFERENCES "ues"("id") ON DELETE CASCADE`,
      `"semestres_annees" ADD CONSTRAINT "FK_162d251eede8420016aa44974c3" FOREIGN KEY ("anneeId") REFERENCES "annees_academiques"("id") ON DELETE CASCADE`,
      `"semestres_annees" ADD CONSTRAINT "FK_b6fec426c768aaf853e290a1aee" FOREIGN KEY ("semestreId") REFERENCES "semestres"("id") ON DELETE RESTRICT`,
      `"fiches_de_cours" ADD CONSTRAINT "FK_ce393c7a30d80c614b9220f8c49" FOREIGN KEY ("redacteurId") REFERENCES "bureaux_de_classe"("id") ON DELETE RESTRICT`,
    ]) await q.query(`ALTER TABLE ${fk} ON UPDATE NO ACTION`);
  }

  public async down(): Promise<void> {
    throw new Error("Migration irréversible : restaurez la sauvegarde faite avant la refonte (pg_restore).");
  }
}
