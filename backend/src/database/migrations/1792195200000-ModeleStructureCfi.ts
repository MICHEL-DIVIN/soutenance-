import { MigrationInterface, QueryRunner } from "typeorm";

/**
 * Structure académique du modèle relationnel du mémoire (reprise du modèle de l'établissement, le CFI, avec les noms
 * d'eduKa) : un CATALOGUE (cycles, filières, niveaux, parcours, classes, semestres, UE, ECUE, salles) DÉCLINÉ PAR
 * ANNÉE (années, semestres d'une année, UE d'une année, classes d'une année). Les noms de tables et de colonnes du code
 * sont gardés (camelCase, identifiants texte) ; la correspondance avec le mémoire est dans
 * `CORRESPONDANCE_MODELE_V7.md`, à la racine du dépôt.
 *
 *   - cycles : + code (unique), nbAnnees, commentaire, actif ;
 *   - filières : + commentaire, actif ; plus de cycle (il passe au parcours, à la classe, au semestre et à l'UE) ;
 *   - niveaux : + commentaire, actif ; `ordre` (le rang) devient unique ;
 *   - parcours : + code (unique), commentaire, actif, cycleId (facultatif) ;
 *   - classes : filière, cycle, niveau, parcours facultatifs (SET NULL) et leurs libellés recopiés, + commentaire,
 *     actif ; la salle passe à la classe de l'année ;
 *   - semestres : + code (unique), libelle, actif, filiereId, cycleId, niveauId (obligatoires) ; le parcours devient
 *     facultatif (SET NULL) ; plus d'unicité (parcours, numéro) ;
 *   - UE (`unites_enseignement`) : UNE UE du catalogue, code unique, + nbCredits, creditsDisponibles, commentaire,
 *     actif, filiereId, cycleId, niveauId, semestreId (obligatoires, ceux du semestre) ; parcours facultatif ; plus
 *     d'année (elle passe à `ues_annees`) ni de table UE-semestres ;
 *   - ECUE (`ues`) : + nbCredits, commentaire, actif, coef, notePlancher ; code unique dans l'UE (plus le nom) ;
 *   - salles : + code (unique), commentaire, actif ; le bâtiment est recopié dans le commentaire ;
 *   - années : + enCours (une seule), reconductible ; semestres d'une année : + ouvert ;
 *   - nouvelles tables `ues_annees` (UE ouverte pour une année) et `classes_annees` (classe ouverte pour une année,
 *     salle facultative) ;
 *   - inscriptions, créneaux (`emplois_du_temps`) et bureaux de classe désignent une classe d'une année
 *     (`classeAnneeId`).
 *
 * Conversion des données existantes, sans perte silencieuse :
 *   - chaque (classe, année) utilisé par une inscription ou un créneau (année de l'UE de l'ECUE) devient une classe de
 *     l'année : libellé = nom de la classe, salle = la salle attitrée de la classe, effectif maximal = capacité de cette
 *     salle, non itinérante ; inscriptions et créneaux y sont rebranchés ;
 *   - chaque mandat de bureau est rattaché à la classe de l'année de l'inscription de l'élu pour l'année qui contient
 *     la date d'élection (règle de lecture d'avant) ;
 *   - une classe qui n'a servi aucune année perd sa salle attitrée : elle est écrite dans le journal des actions
 *     (auteur « Migration (modèle du CFI) ») ;
 *   - chaque UE (une par année jusqu'ici) devient une UE du catalogue (même identifiant) et une UE de son année ;
 *     son semestre unique devient `semestreId` ;
 *   - valeurs sans source, posées par défaut et à compléter par la division des affaires pédagogiques : crédits des UE
 *     et des ECUE (0), coefficient des ECUE (1), note plancher (vide), année reconductible (non) ; codes générés :
 *     cycle (lettres du nom), parcours (code de la filière + lettres du nom), semestre (code du parcours + Sn),
 *     salle (son nom) ; nombre d'années d'un cycle : 3 pour « Licence… », 2 pour « Master… », sinon le nombre de
 *     niveaux distincts de ses semestres.
 *
 * La migration s'arrête (et tout est annulé), avec la liste des lignes en cause, si une donnée ne trouve pas sa place :
 * UE sur plusieurs semestres (ou sans semestre), même code d'UE dans deux années, semestre d'un numéro sans niveau,
 * mandat de bureau sans inscription l'année de l'élection, cycle dont la durée ne se déduit pas.
 *
 * Irréversible : pour revenir en arrière, restaurer la sauvegarde faite avant la migration (pg_restore).
 */
export class ModeleStructureCfi1792195200000 implements MigrationInterface {
  name = "ModeleStructureCfi1792195200000";

  public async up(q: QueryRunner): Promise<void> {
    const AUTEUR = "Migration (modèle du CFI)";
    /** La requête renvoie une colonne `ligne` par donnée en cause : aucune ligne attendue. */
    const exigerAucune = async (sql: string, message: string) => {
      const lignes = (await q.query(sql)) as { ligne: string }[];
      if (lignes.length > 0) {
        const liste = lignes.slice(0, 30).map((l) => l.ligne).join(" ; ");
        throw new Error(`${message} (${lignes.length}) : ${liste}${lignes.length > 30 ? " ; …" : ""}`);
      }
    };
    /** Supprime les clés étrangères d'une colonne, quel que soit leur nom. */
    const supprimerFk = async (table: string, colonne: string) => {
      const noms = (await q.query(
        `SELECT c.conname FROM pg_constraint c JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = ANY (c.conkey)
          WHERE c.contype = 'f' AND c.conrelid = $1::regclass AND a.attname = $2`,
        [`public."${table}"`, colonne],
      )) as { conname: string }[];
      for (const { conname } of noms) await q.query(`ALTER TABLE "${table}" DROP CONSTRAINT "${conname}"`);
    };
    const fk = (table: string, colonne: string, cible: string, regle: "RESTRICT" | "CASCADE" | "SET NULL") =>
      q.query(`ALTER TABLE "${table}" ADD CONSTRAINT "FK_${table}_${colonne}" FOREIGN KEY ("${colonne}") REFERENCES "${cible}"("id") ON DELETE ${regle} ON UPDATE NO ACTION`);
    const index = (table: string, colonne: string) => q.query(`CREATE INDEX IF NOT EXISTS "IDX_${table}_${colonne}" ON "${table}" ("${colonne}")`);

    await q.query(`SET LOCAL lock_timeout = '60s'`);
    await q.query(`LOCK TABLE "cycles", "filieres", "niveaux", "parcours", "classes", "semestres", "semestres_annees", "unites_enseignement",
      "unites_enseignement_semestres", "ues", "salles", "annees_academiques", "inscriptions", "emplois_du_temps", "bureaux_de_classe",
      "journal_actions" IN ACCESS EXCLUSIVE MODE`);

    // ================================================================ contrôles préalables (rien n'est encore modifié)
    await exigerAucune(
      `SELECT u."code" || ' (' || a."libelle" || ', ' || COUNT(us."semestreId") || ' semestre(s))' AS ligne
         FROM "unites_enseignement" u JOIN "annees_academiques" a ON a."id" = u."anneeId"
         LEFT JOIN "unites_enseignement_semestres" us ON us."uniteId" = u."id"
        GROUP BY u."id", u."code", a."libelle" HAVING COUNT(us."semestreId") <> 1 ORDER BY 1`,
      "Le modèle rattache une UE à UN seul semestre : ces UE en ont plusieurs (ou aucun). Scindez-les ou retirez des semestres avant la migration",
    );
    await exigerAucune(
      `SELECT upper(btrim(u."code")) || ' (' || string_agg(a."libelle", ', ' ORDER BY a."dateDebut") || ')' AS ligne
         FROM "unites_enseignement" u JOIN "annees_academiques" a ON a."id" = u."anneeId"
        GROUP BY upper(btrim(u."code")) HAVING COUNT(*) > 1 ORDER BY 1`,
      "Le code d'une UE du catalogue est unique : ces codes existent dans plusieurs années (UE recréées chaque année). Rien ne prouve qu'il s'agit de la même UE : renommez le code de l'une d'elles (par exemple suffixe de l'année) ou supprimez le doublon avant la migration",
    );
    await exigerAucune(
      `SELECT 'S' || s."numero" || ' du parcours ' || p."nom" AS ligne FROM "semestres" s JOIN "parcours" p ON p."id" = s."parcoursId"
        WHERE NOT EXISTS (SELECT 1 FROM "niveaux" n WHERE n."ordre" = (s."numero" + 1) / 2) ORDER BY 1`,
      "Ces semestres n'ont pas de niveau correspondant (S2n-1 et S2n relèvent du niveau de rang n)",
    );
    await exigerAucune(
      `SELECT b."id" || ' (élu ' || b."etudiantId" || ', ' || b."dateElection" || ')' AS ligne FROM "bureaux_de_classe" b
        WHERE NOT EXISTS (SELECT 1 FROM "inscriptions" i JOIN "annees_academiques" a ON a."id" = i."anneeId"
                           WHERE i."etudiantId" = b."etudiantId" AND b."dateElection" BETWEEN a."dateDebut" AND a."dateFin")`,
      "Ces mandats de bureau n'ont pas d'inscription de l'élu pour l'année de l'élection : leur classe ne se retrouve pas",
    );

    // ================================================================ cycles
    await q.query(`ALTER TABLE "cycles" ADD "code" text, ADD "nbAnnees" integer, ADD "commentaire" text, ADD "actif" boolean NOT NULL DEFAULT true`);
    await q.query(`UPDATE "cycles" c SET "code" = x."code" FROM (
        SELECT "id", base || CASE WHEN COUNT(*) OVER (PARTITION BY base) > 1 THEN '-' || ROW_NUMBER() OVER (PARTITION BY base ORDER BY "nom") ELSE '' END AS "code"
        FROM (SELECT "id", "nom", COALESCE(NULLIF(upper(left(regexp_replace("nom", '[^[:alnum:]]', '', 'g'), 3)), ''), 'CYC') AS base FROM "cycles") b
      ) x WHERE x."id" = c."id"`);
    await q.query(`UPDATE "cycles" c SET "nbAnnees" = CASE
        WHEN c."nom" ILIKE 'licence%' THEN 3
        WHEN c."nom" ILIKE 'master%' THEN 2
        ELSE NULLIF((SELECT COUNT(DISTINCT (s."numero" + 1) / 2) FROM "semestres" s JOIN "parcours" p ON p."id" = s."parcoursId"
                      JOIN "filieres" f ON f."id" = p."filiereId" WHERE f."cycleId" = c."id"), 0) END`);
    await exigerAucune(`SELECT "nom" AS ligne FROM "cycles" WHERE "nbAnnees" IS NULL ORDER BY 1`,
      "La durée (nombre d'années) de ces cycles ne se déduit ni de leur nom ni de leurs semestres : donnez-leur au moins un semestre, ou renommez-les « Licence… » / « Master… »");
    await q.query(`ALTER TABLE "cycles" ALTER COLUMN "code" SET NOT NULL, ALTER COLUMN "nbAnnees" SET NOT NULL`);
    await q.query(`ALTER TABLE "cycles" ADD CONSTRAINT "CHK_cycles_nb_annees" CHECK ("nbAnnees" > 0)`);
    await q.query(`DROP INDEX IF EXISTS "public"."UQ_cycles_nom"`);
    await q.query(`CREATE UNIQUE INDEX "UQ_cycles_code" ON "cycles" ("code")`);

    // ================================================================ niveaux, filières
    await q.query(`ALTER TABLE "niveaux" ADD "commentaire" text, ADD "actif" boolean NOT NULL DEFAULT true`);
    await q.query(`DROP INDEX IF EXISTS "public"."UQ_niveaux_libelle"`);
    await q.query(`CREATE UNIQUE INDEX "UQ_niveaux_ordre" ON "niveaux" ("ordre")`);
    await q.query(`ALTER TABLE "filieres" ADD "commentaire" text, ADD "actif" boolean NOT NULL DEFAULT true`);
    await q.query(`DROP INDEX IF EXISTS "public"."UQ_filieres_nom"`);

    // ================================================================ parcours (le cycle de sa filière)
    await q.query(`ALTER TABLE "parcours" ADD "code" text, ADD "commentaire" text, ADD "actif" boolean NOT NULL DEFAULT true, ADD "cycleId" text`);
    await q.query(`UPDATE "parcours" p SET "cycleId" = f."cycleId" FROM "filieres" f WHERE f."id" = p."filiereId"`);
    await q.query(`UPDATE "parcours" p SET "code" = x."code" FROM (
        SELECT "id", base || CASE WHEN COUNT(*) OVER (PARTITION BY base) > 1 THEN '-' || ROW_NUMBER() OVER (PARTITION BY base ORDER BY "nom", "id") ELSE '' END AS "code"
        FROM (SELECT p."id", p."nom", f."code" || '-' || COALESCE(NULLIF(upper(left(regexp_replace(p."nom", '[^[:alnum:]]', '', 'g'), 6)), ''), 'PAR') AS base
                FROM "parcours" p JOIN "filieres" f ON f."id" = p."filiereId") b
      ) x WHERE x."id" = p."id"`);
    await q.query(`ALTER TABLE "parcours" ALTER COLUMN "code" SET NOT NULL`);
    await q.query(`DROP INDEX IF EXISTS "public"."UQ_parcours_filiere_nom"`);
    await q.query(`CREATE UNIQUE INDEX "UQ_parcours_code" ON "parcours" ("code")`);

    // ================================================================ semestres (filière, cycle, niveau du parcours)
    await q.query(`ALTER TABLE "semestres" ADD "code" text, ADD "libelle" text, ADD "actif" boolean NOT NULL DEFAULT true,
      ADD "filiereId" text, ADD "cycleId" text, ADD "niveauId" text`);
    await q.query(`UPDATE "semestres" s SET "filiereId" = p."filiereId", "cycleId" = f."cycleId",
        "niveauId" = (SELECT n."id" FROM "niveaux" n WHERE n."ordre" = (s."numero" + 1) / 2),
        "code" = p."code" || '-S' || s."numero", "libelle" = 'Semestre ' || s."numero"
      FROM "parcours" p JOIN "filieres" f ON f."id" = p."filiereId" WHERE p."id" = s."parcoursId"`);
    await q.query(`ALTER TABLE "semestres" ALTER COLUMN "code" SET NOT NULL, ALTER COLUMN "libelle" SET NOT NULL, ALTER COLUMN "filiereId" SET NOT NULL,
      ALTER COLUMN "cycleId" SET NOT NULL, ALTER COLUMN "niveauId" SET NOT NULL, ALTER COLUMN "parcoursId" DROP NOT NULL`);
    await q.query(`DROP INDEX IF EXISTS "public"."UQ_semestres_parcours_numero"`);
    await q.query(`CREATE UNIQUE INDEX "UQ_semestres_code" ON "semestres" ("code")`);
    await q.query(`ALTER TABLE "semestres" ADD CONSTRAINT "CHK_semestres_numero" CHECK ("numero" BETWEEN 1 AND 10)`);
    await supprimerFk("semestres", "parcoursId");

    // ================================================================ UE : catalogue + UE de l'année
    await q.query(`CREATE TABLE "ues_annees" ("id" text NOT NULL, "nbCredits" numeric(5,2) NOT NULL DEFAULT 0, "creditsDisponibles" numeric(5,2) NOT NULL DEFAULT 0,
      "reconduite" boolean NOT NULL DEFAULT false, "ajustements" jsonb, "uniteId" text NOT NULL, "anneeId" text NOT NULL,
      CONSTRAINT "CHK_ues_annees_credits" CHECK ("nbCredits" >= 0 AND "creditsDisponibles" >= 0), CONSTRAINT "PK_ues_annees" PRIMARY KEY ("id"))`);
    await q.query(`INSERT INTO "ues_annees" ("id", "uniteId", "anneeId", "reconduite")
      SELECT 'uea_' || substr(md5(u."id" || '|' || u."anneeId"), 1, 12), u."id", u."anneeId", false FROM "unites_enseignement" u`);
    await q.query(`ALTER TABLE "unites_enseignement" ADD "nbCredits" numeric(5,2) NOT NULL DEFAULT 0, ADD "creditsDisponibles" numeric(5,2) NOT NULL DEFAULT 0,
      ADD "commentaire" text, ADD "actif" boolean NOT NULL DEFAULT true, ADD "filiereId" text, ADD "cycleId" text, ADD "niveauId" text, ADD "semestreId" text`);
    await q.query(`UPDATE "unites_enseignement" u SET "semestreId" = s."id", "filiereId" = s."filiereId", "cycleId" = s."cycleId", "niveauId" = s."niveauId"
      FROM "unites_enseignement_semestres" us JOIN "semestres" s ON s."id" = us."semestreId" WHERE us."uniteId" = u."id"`);
    await q.query(`UPDATE "unites_enseignement" SET "code" = upper(btrim("code"))`);
    await q.query(`ALTER TABLE "unites_enseignement" ALTER COLUMN "filiereId" SET NOT NULL, ALTER COLUMN "cycleId" SET NOT NULL,
      ALTER COLUMN "niveauId" SET NOT NULL, ALTER COLUMN "semestreId" SET NOT NULL, ALTER COLUMN "parcoursId" DROP NOT NULL`);
    await q.query(`ALTER TABLE "unites_enseignement" ADD CONSTRAINT "CHK_unites_enseignement_credits" CHECK ("nbCredits" >= 0 AND "creditsDisponibles" >= 0)`);
    await q.query(`DROP INDEX IF EXISTS "public"."UQ_unites_enseignement_code_annee"`);
    await q.query(`DROP INDEX IF EXISTS "public"."UQ_unites_enseignement_nom_annee"`);
    await q.query(`CREATE UNIQUE INDEX "UQ_unites_enseignement_code" ON "unites_enseignement" ("code")`);
    await supprimerFk("unites_enseignement", "parcoursId");
    await q.query(`DROP TABLE "unites_enseignement_semestres"`);
    // `anneeId` de l'UE est lu plus bas (créneaux) : retiré à la fin.

    // ================================================================ ECUE
    await q.query(`ALTER TABLE "ues" ADD "nbCredits" numeric(5,2) NOT NULL DEFAULT 0, ADD "commentaire" text, ADD "actif" boolean NOT NULL DEFAULT true,
      ADD "coef" integer NOT NULL DEFAULT 1, ADD "notePlancher" numeric(4,2)`);
    await q.query(`ALTER TABLE "ues" ADD CONSTRAINT "CHK_ues_coef" CHECK ("coef" > 0)`);
    await q.query(`ALTER TABLE "ues" ADD CONSTRAINT "CHK_ues_note_plancher" CHECK ("notePlancher" IS NULL OR "notePlancher" BETWEEN 0 AND 20)`);
    await q.query(`DROP INDEX IF EXISTS "public"."UQ_ues_unite_nom"`);

    // ================================================================ salles
    await q.query(`ALTER TABLE "salles" ADD "code" text, ADD "commentaire" text, ADD "actif" boolean NOT NULL DEFAULT true`);
    await q.query(`UPDATE "salles" SET "code" = btrim("nom"), "commentaire" = CASE WHEN btrim(COALESCE("batiment", '')) <> '' THEN 'Bâtiment : ' || btrim("batiment") END`);
    await q.query(`ALTER TABLE "salles" ALTER COLUMN "code" SET NOT NULL`);
    await q.query(`ALTER TABLE "salles" ADD CONSTRAINT "CHK_salles_code" CHECK (btrim("code") <> '')`);
    await q.query(`ALTER TABLE "salles" DROP COLUMN "batiment"`);
    await q.query(`DROP INDEX IF EXISTS "public"."UQ_salles_nom"`);
    await q.query(`CREATE UNIQUE INDEX "UQ_salles_code" ON "salles" (lower(btrim("code")))`);

    // ================================================================ années, semestres d'une année
    await q.query(`ALTER TABLE "annees_academiques" ADD "enCours" boolean NOT NULL DEFAULT false, ADD "reconductible" boolean NOT NULL DEFAULT false`);
    await q.query(`UPDATE "annees_academiques" SET "enCours" = (CURRENT_DATE BETWEEN "dateDebut" AND "dateFin")`);
    await q.query(`CREATE UNIQUE INDEX "UQ_annees_en_cours" ON "annees_academiques" ("enCours") WHERE "enCours"`);
    await q.query(`ALTER TABLE "semestres_annees" ADD "ouvert" boolean NOT NULL DEFAULT true`);

    // ================================================================ classes de l'année
    await q.query(`CREATE TABLE "classes_annees" ("id" text NOT NULL, "libelle" text NOT NULL, "effectifMax" integer NOT NULL, "actif" boolean NOT NULL DEFAULT true,
      "itinerante" boolean NOT NULL DEFAULT false, "classeId" text NOT NULL, "anneeId" text NOT NULL, "salleId" text,
      CONSTRAINT "CHK_classes_annees_libelle" CHECK (btrim("libelle") <> ''), CONSTRAINT "CHK_classes_annees_effectif" CHECK ("effectifMax" >= 0),
      CONSTRAINT "PK_classes_annees" PRIMARY KEY ("id"))`);
    await q.query(`INSERT INTO "classes_annees" ("id", "libelle", "effectifMax", "actif", "itinerante", "classeId", "anneeId", "salleId")
      SELECT 'cla_' || substr(md5(x."classeId" || '|' || x."anneeId"), 1, 12), c."nom", COALESCE(s."capacite", 0), true, c."salleId" IS NULL, x."classeId", x."anneeId", c."salleId"
      FROM (SELECT "classeId", "anneeId" FROM "inscriptions"
            UNION SELECT e."classeId", un."anneeId" FROM "emplois_du_temps" e JOIN "ues" ec ON ec."id" = e."ueId" JOIN "unites_enseignement" un ON un."id" = ec."uniteId") x
      JOIN "classes" c ON c."id" = x."classeId" LEFT JOIN "salles" s ON s."id" = c."salleId"`);
    // Une classe qui n'a servi aucune année n'a pas de classe d'année où garder sa salle : trace dans le journal.
    await q.query(`INSERT INTO "journal_actions" ("id", "date", "auteurId", "auteur", "action", "cible", "details")
      SELECT 'jrn_' || substr(md5('cfi|salle|' || c."id"), 1, 12), now(), NULL, '${AUTEUR}', 'classe_modifiee', c."nom",
             'salle attitrée retirée (la salle se donne désormais à la classe pour une année) : ' || s."nom"
      FROM "classes" c JOIN "salles" s ON s."id" = c."salleId"
      WHERE NOT EXISTS (SELECT 1 FROM "classes_annees" ca WHERE ca."classeId" = c."id")`);

    // Inscriptions, créneaux et bureaux désignent la classe de l'année.
    await q.query(`ALTER TABLE "inscriptions" ADD "classeAnneeId" text`);
    await q.query(`UPDATE "inscriptions" i SET "classeAnneeId" = ca."id" FROM "classes_annees" ca WHERE ca."classeId" = i."classeId" AND ca."anneeId" = i."anneeId"`);
    await q.query(`ALTER TABLE "emplois_du_temps" ADD "classeAnneeId" text`);
    await q.query(`UPDATE "emplois_du_temps" e SET "classeAnneeId" = ca."id"
      FROM "ues" ec JOIN "unites_enseignement" un ON un."id" = ec."uniteId" JOIN "classes_annees" ca ON ca."anneeId" = un."anneeId"
      WHERE ec."id" = e."ueId" AND ca."classeId" = e."classeId"`);
    await q.query(`ALTER TABLE "bureaux_de_classe" ADD "classeAnneeId" text`);
    await q.query(`UPDATE "bureaux_de_classe" b SET "classeAnneeId" = ca."id"
      FROM "inscriptions" i JOIN "annees_academiques" a ON a."id" = i."anneeId" JOIN "classes_annees" ca ON ca."classeId" = i."classeId" AND ca."anneeId" = i."anneeId"
      WHERE i."etudiantId" = b."etudiantId" AND b."dateElection" BETWEEN a."dateDebut" AND a."dateFin"`);
    for (const t of ["inscriptions", "emplois_du_temps", "bureaux_de_classe"]) {
      await exigerAucune(`SELECT "id" AS ligne FROM "${t}" WHERE "classeAnneeId" IS NULL`, `Ces lignes de ${t} n'ont pas retrouvé leur classe de l'année`);
      await q.query(`ALTER TABLE "${t}" ALTER COLUMN "classeAnneeId" SET NOT NULL`);
    }
    // Retirer une colonne retire aussi ses index (dont l'unicité (étudiant, année)) et ses clés étrangères.
    await q.query(`ALTER TABLE "inscriptions" DROP COLUMN "classeId", DROP COLUMN "anneeId"`);
    await q.query(`ALTER TABLE "emplois_du_temps" DROP COLUMN "classeId"`);
    await q.query(`ALTER TABLE "unites_enseignement" DROP COLUMN "anneeId"`);
    await q.query(`CREATE UNIQUE INDEX "UQ_inscriptions_etudiant_classe_annee" ON "inscriptions" ("etudiantId", "classeAnneeId")`);
    await q.query(`CREATE UNIQUE INDEX "UQ_classes_annees_classe_annee" ON "classes_annees" ("classeId", "anneeId")`);
    await q.query(`CREATE UNIQUE INDEX "UQ_ues_annees_unite_annee" ON "ues_annees" ("uniteId", "anneeId")`);

    // ================================================================ classes du catalogue
    await q.query(`ALTER TABLE "classes" ADD "commentaire" text, ADD "actif" boolean NOT NULL DEFAULT true, ADD "libelleNiveau" text, ADD "libelleFiliere" text,
      ADD "libelleCycle" text, ADD "libelleParcours" text, ADD "filiereId" text, ADD "cycleId" text`);
    await q.query(`UPDATE "classes" c SET "filiereId" = p."filiereId", "cycleId" = p."cycleId", "libelleParcours" = p."nom", "libelleFiliere" = f."nom",
        "libelleCycle" = cy."nom", "libelleNiveau" = n."libelle"
      FROM "parcours" p JOIN "filieres" f ON f."id" = p."filiereId" LEFT JOIN "cycles" cy ON cy."id" = p."cycleId", "niveaux" n
      WHERE p."id" = c."parcoursId" AND n."id" = c."niveauId"`);
    await q.query(`ALTER TABLE "classes" ALTER COLUMN "parcoursId" DROP NOT NULL, ALTER COLUMN "niveauId" DROP NOT NULL`);
    await supprimerFk("classes", "parcoursId");
    await supprimerFk("classes", "niveauId");
    await q.query(`ALTER TABLE "classes" DROP COLUMN "salleId"`);

    // ================================================================ filière sans cycle
    await q.query(`ALTER TABLE "filieres" DROP COLUMN "cycleId"`);

    // ================================================================ index et clés étrangères
    for (const [t, c] of [
      ["parcours", "cycleId"], ["classes", "filiereId"], ["classes", "cycleId"], ["semestres", "filiereId"], ["semestres", "cycleId"], ["semestres", "niveauId"],
      ["unites_enseignement", "filiereId"], ["unites_enseignement", "cycleId"], ["unites_enseignement", "niveauId"], ["unites_enseignement", "semestreId"],
      ["ues_annees", "uniteId"], ["ues_annees", "anneeId"], ["classes_annees", "classeId"], ["classes_annees", "anneeId"], ["classes_annees", "salleId"],
      ["inscriptions", "classeAnneeId"], ["emplois_du_temps", "classeAnneeId"], ["bureaux_de_classe", "classeAnneeId"],
    ] as const) await index(t, c);

    await fk("parcours", "cycleId", "cycles", "SET NULL");
    await fk("classes", "filiereId", "filieres", "SET NULL");
    await fk("classes", "cycleId", "cycles", "SET NULL");
    await fk("classes", "niveauId", "niveaux", "SET NULL");
    await fk("classes", "parcoursId", "parcours", "SET NULL");
    await fk("semestres", "filiereId", "filieres", "RESTRICT");
    await fk("semestres", "cycleId", "cycles", "RESTRICT");
    await fk("semestres", "niveauId", "niveaux", "RESTRICT");
    await fk("semestres", "parcoursId", "parcours", "SET NULL");
    await fk("unites_enseignement", "filiereId", "filieres", "RESTRICT");
    await fk("unites_enseignement", "cycleId", "cycles", "RESTRICT");
    await fk("unites_enseignement", "niveauId", "niveaux", "RESTRICT");
    await fk("unites_enseignement", "semestreId", "semestres", "RESTRICT");
    await fk("unites_enseignement", "parcoursId", "parcours", "SET NULL");
    await fk("ues_annees", "uniteId", "unites_enseignement", "RESTRICT");
    await fk("ues_annees", "anneeId", "annees_academiques", "CASCADE");
    await fk("classes_annees", "classeId", "classes", "RESTRICT");
    await fk("classes_annees", "anneeId", "annees_academiques", "RESTRICT");
    await fk("classes_annees", "salleId", "salles", "SET NULL");
    await fk("inscriptions", "classeAnneeId", "classes_annees", "RESTRICT");
    await fk("emplois_du_temps", "classeAnneeId", "classes_annees", "RESTRICT");
    await fk("bureaux_de_classe", "classeAnneeId", "classes_annees", "RESTRICT");
  }

  public async down(): Promise<void> {
    throw new Error("Migration irréversible : restaurez la sauvegarde faite avant le passage au modèle du CFI (pg_restore).");
  }
}
