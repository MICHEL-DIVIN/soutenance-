import { MigrationInterface, QueryRunner } from "typeorm";

/**
 * Alignement de la STRUCTURE du modèle sur la conception finale du mémoire (diagramme de classes, figure 5.2 ;
 * schéma relationnel, figure 6.1). Les noms des tables et des colonnes ne changent pas ici (renommage à part).
 *
 *   1. Le semestre appartient à un parcours (`semestres.parcoursId`, unique (parcoursId, numero)) : plus de lien
 *      Niveau-Semestre (colonne `niveauId` retirée) ni Parcours-Niveau (table `parcours_niveaux` supprimée). Le
 *      catalogue global « sem_S1 » … « sem_S10 » disparaît : chaque parcours reçoit ses propres semestres.
 *   2. Une UE se déroule au cours d'un ou de plusieurs semestres : table d'association `unites_enseignement_semestres`
 *      (uniteId, semestreId), clé composée, CASCADE sur l'UE, RESTRICT sur le semestre ; colonne
 *      `unites_enseignement.semestreId` retirée.
 *   3. La salle est portée par la classe (`classes.salleId`, obligatoire) : plus de salle sur le créneau
 *      (`emplois_du_temps.salleId`) ni sur la séance (`seances.salleId`).
 *   4. Plus de remplaçant sur la séance (`seances.remplacantId`).
 *   5. Le bureau de classe désigne l'étudiant (`bureaux_de_classe.etudiantId`), unique (etudiantId, role,
 *      dateElection) ; la classe et l'année du mandat se lisent dans l'inscription de l'étudiant pour l'année qui
 *      contient la date d'élection.
 *   6. Matricule unique parmi les utilisateurs (unicité simple du tableau 6.3).
 *
 * Conversion des données existantes :
 *   - semestres : pour chaque parcours, les semestres des niveaux qu'il couvrait (S2n-1 et S2n pour le niveau
 *     d'ordre n), ceux de ses UE et ceux des niveaux de ses classes ; chaque semestre daté d'une année
 *     (`semestres_annees`) est recopié, mêmes dates, pour chaque parcours qui a ce numéro de semestre. Un semestre
 *     daté qu'aucun parcours ne suit (aucune classe, aucune UE, aucun niveau couvert) n'a plus de sens et est retiré ;
 *   - UE : son ancien semestre devient le semestre de même numéro de son parcours, dans la table d'association ;
 *   - salle de la classe : la salle la plus utilisée par les créneaux de la classe (à égalité, la première par nom) ;
 *     une classe sans créneau reçoit la salle « Salle à attribuer », créée au besoin, que la scolarité remplacera ;
 *   - ce qui ne peut pas être gardé dans la nouvelle structure est recopié dans le journal des actions
 *     (`journal_actions`, auteur « Migration ») : salle d'un créneau différente de celle retenue pour sa classe,
 *     salle exceptionnelle d'une séance, remplaçant d'une séance ;
 *   - bureau : l'étudiant de l'inscription du mandat.
 * La migration s'arrête (et tout est annulé) si une donnée ne trouve pas sa place.
 *
 * Irréversible : pour revenir en arrière, restaurer la sauvegarde faite avant la migration (pg_restore).
 */
export class AlignementStructureMemoire1792108800000 implements MigrationInterface {
  name = "AlignementStructureMemoire1792108800000";

  public async up(q: QueryRunner): Promise<void> {
    const nombre = async (sql: string): Promise<number> => Number((await q.query(sql))[0]?.n ?? 0);
    const exiger = async (sql: string, message: string) => {
      const n = await nombre(sql);
      if (n > 0) throw new Error(`${message} (${n} ligne${n > 1 ? "s" : ""}).`);
    };
    const AUTEUR = "Migration (alignement sur le mémoire)";

    await q.query(`SET LOCAL lock_timeout = '60s'`);
    await q.query(`LOCK TABLE "utilisateurs", "parcours", "parcours_niveaux", "niveaux", "semestres", "semestres_annees", "unites_enseignement",
      "classes", "salles", "emplois_du_temps", "seances", "inscriptions", "annees_academiques", "bureaux_de_classe", "journal_actions" IN ACCESS EXCLUSIVE MODE`);

    // ---------------------------------------------------------------- 6. matricule unique
    await exiger(
      `SELECT COUNT(*) AS n FROM (SELECT "matricule" FROM "utilisateurs" WHERE "matricule" IS NOT NULL GROUP BY "matricule" HAVING COUNT(*) > 1) d`,
      "Des utilisateurs partagent le même matricule : corrigez-les avant la migration",
    );
    await q.query(`CREATE UNIQUE INDEX "UQ_utilisateurs_matricule" ON "utilisateurs" ("matricule") WHERE "matricule" IS NOT NULL`);

    // ---------------------------------------------------------------- 1. semestres rattachés au parcours
    await q.query(`CREATE TEMP TABLE "_psem" ON COMMIT DROP AS
      SELECT DISTINCT x."parcoursId", x."numero",
             'sem_' || substr(md5(x."parcoursId" || '|' || x."numero"), 1, 12) AS "id"
      FROM (
        SELECT pn."parcoursId", (n."ordre" - 1) * 2 + k AS "numero"
          FROM "parcours_niveaux" pn JOIN "niveaux" n ON n."id" = pn."niveauId" CROSS JOIN (VALUES (1), (2)) v(k)
        UNION
        SELECT u."parcoursId", s."numero" FROM "unites_enseignement" u JOIN "semestres" s ON s."id" = u."semestreId"
        UNION
        SELECT c."parcoursId", (n."ordre" - 1) * 2 + k
          FROM "classes" c JOIN "niveaux" n ON n."id" = c."niveauId" CROSS JOIN (VALUES (1), (2)) v(k)
      ) x`);
    // L'ancien catalogue (« sem_S1 »…) reste le temps de la conversion : correspondance par numéro.
    await q.query(`CREATE TEMP TABLE "_ancien" ON COMMIT DROP AS SELECT "id", "numero" FROM "semestres"`);
    await q.query(`ALTER TABLE "semestres" DROP COLUMN "niveauId"`);
    await q.query(`DROP INDEX IF EXISTS "public"."UQ_semestres_numero"`);
    await q.query(`ALTER TABLE "semestres" ADD "parcoursId" text`);
    await q.query(`INSERT INTO "semestres" ("id", "numero", "type", "parcoursId")
      SELECT p."id", p."numero", CASE WHEN p."numero" % 2 = 1 THEN 'impair' ELSE 'pair' END::"public"."type_semestre", p."parcoursId" FROM "_psem" p`);

    // Semestres datés : un par parcours qui a ce numéro de semestre, mêmes dates.
    await q.query(`INSERT INTO "semestres_annees" ("id", "anneeId", "semestreId", "dateDebut", "dateFin")
      SELECT 'sma_' || substr(md5(sa."id" || '|' || p."id"), 1, 12), sa."anneeId", p."id", sa."dateDebut", sa."dateFin"
      FROM "semestres_annees" sa JOIN "_ancien" a ON a."id" = sa."semestreId" JOIN "_psem" p ON p."numero" = a."numero"`);
    await q.query(`DELETE FROM "semestres_annees" WHERE "semestreId" IN (SELECT "id" FROM "_ancien")`);

    // UE : association avec le semestre de même numéro de son parcours.
    await q.query(`CREATE TABLE "unites_enseignement_semestres" ("uniteId" text NOT NULL, "semestreId" text NOT NULL,
      CONSTRAINT "PK_65cfa1c6e3c39e1c2f992d01cae" PRIMARY KEY ("uniteId", "semestreId"))`);
    await q.query(`INSERT INTO "unites_enseignement_semestres" ("uniteId", "semestreId")
      SELECT u."id", p."id" FROM "unites_enseignement" u JOIN "_ancien" a ON a."id" = u."semestreId"
      JOIN "_psem" p ON p."parcoursId" = u."parcoursId" AND p."numero" = a."numero"`);
    await exiger(
      `SELECT COUNT(*) AS n FROM "unites_enseignement" u WHERE NOT EXISTS (SELECT 1 FROM "unites_enseignement_semestres" us WHERE us."uniteId" = u."id")`,
      "Des UE n'ont pas retrouvé leur semestre dans leur parcours",
    );
    await q.query(`ALTER TABLE "unites_enseignement" DROP COLUMN "semestreId"`);
    await q.query(`DELETE FROM "semestres" WHERE "id" IN (SELECT "id" FROM "_ancien")`);
    await q.query(`ALTER TABLE "semestres" ALTER COLUMN "parcoursId" SET NOT NULL`);
    await q.query(`CREATE INDEX "IDX_24ea38b9ad805bfb42497d6105" ON "semestres" ("parcoursId")`);
    await q.query(`CREATE UNIQUE INDEX "UQ_semestres_parcours_numero" ON "semestres" ("parcoursId", "numero")`);
    await q.query(`CREATE INDEX "IDX_9ad56cf601c59dea822886fcac" ON "unites_enseignement_semestres" ("uniteId")`);
    await q.query(`CREATE INDEX "IDX_fe26ce055962d7ee9f302695a1" ON "unites_enseignement_semestres" ("semestreId")`);
    await q.query(`DROP TABLE "parcours_niveaux"`);

    // ---------------------------------------------------------------- 3. salle portée par la classe
    await q.query(`ALTER TABLE "classes" ADD "salleId" text`);
    await q.query(`UPDATE "classes" c SET "salleId" = x."salleId" FROM (
        SELECT DISTINCT ON (e."classeId") e."classeId", e."salleId"
        FROM "emplois_du_temps" e JOIN "salles" s ON s."id" = e."salleId"
        GROUP BY e."classeId", e."salleId", s."nom"
        ORDER BY e."classeId", COUNT(*) DESC, s."nom"
      ) x WHERE x."classeId" = c."id"`);
    if ((await nombre(`SELECT COUNT(*) AS n FROM "classes" WHERE "salleId" IS NULL`)) > 0) {
      await q.query(`INSERT INTO "salles" ("id", "nom", "capacite", "batiment")
        SELECT 'sal_a_attribuer', 'Salle à attribuer', 1, 'À préciser'
        WHERE NOT EXISTS (SELECT 1 FROM "salles" WHERE lower("nom") = lower('Salle à attribuer'))`);
      await q.query(`UPDATE "classes" SET "salleId" = (SELECT "id" FROM "salles" WHERE lower("nom") = lower('Salle à attribuer') LIMIT 1) WHERE "salleId" IS NULL`);
    }
    // Créneaux dont la salle n'est pas celle retenue pour la classe : trace dans le journal.
    await q.query(`INSERT INTO "journal_actions" ("id", "date", "auteurId", "auteur", "action", "cible", "details")
      SELECT 'jrn_' || substr(md5('edt|' || e."id"), 1, 12), now(), NULL, '${AUTEUR}', 'creneau_modifie',
             c."nom" || ', ' || e."jour" || ' ' || e."heureDebut" || '-' || e."heureFin",
             'salle du créneau retirée : ' || se."nom" || ' (la classe a désormais la salle ' || sc."nom" || ')'
      FROM "emplois_du_temps" e JOIN "classes" c ON c."id" = e."classeId"
      JOIN "salles" se ON se."id" = e."salleId" JOIN "salles" sc ON sc."id" = c."salleId"
      WHERE e."salleId" <> c."salleId"`);
    // Salles exceptionnelles et remplaçants des séances : trace dans le journal.
    await q.query(`INSERT INTO "journal_actions" ("id", "date", "auteurId", "auteur", "action", "cible", "details")
      SELECT 'jrn_' || substr(md5('sal|' || s."id"), 1, 12), now(), NULL, '${AUTEUR}', 'salle_seance_changee',
             c."nom" || ', séance du ' || s."date" || ' ' || s."heureDebut", 'salle de la séance : ' || sa."nom"
      FROM "seances" s JOIN "emplois_du_temps" e ON e."id" = s."emploiDuTempsId" JOIN "classes" c ON c."id" = e."classeId"
      JOIN "salles" sa ON sa."id" = s."salleId"`);
    await q.query(`INSERT INTO "journal_actions" ("id", "date", "auteurId", "auteur", "action", "cible", "details")
      SELECT 'jrn_' || substr(md5('rem|' || s."id"), 1, 12), now(), NULL, '${AUTEUR}', 'remplacant_affecte',
             c."nom" || ', séance du ' || s."date" || ' ' || s."heureDebut", 'remplaçant : ' || u."identifiant" || ' (' || u."id" || ')'
      FROM "seances" s JOIN "emplois_du_temps" e ON e."id" = s."emploiDuTempsId" JOIN "classes" c ON c."id" = e."classeId"
      JOIN "utilisateurs" u ON u."id" = s."remplacantId"`);
    await q.query(`ALTER TABLE "classes" ALTER COLUMN "salleId" SET NOT NULL`);
    await q.query(`CREATE INDEX "IDX_0f1af24ba077ebb9d7536ba707" ON "classes" ("salleId")`);
    // Supprimer la colonne supprime aussi ses index et ses clés étrangères.
    await q.query(`ALTER TABLE "emplois_du_temps" DROP COLUMN "salleId"`);
    await q.query(`ALTER TABLE "seances" DROP COLUMN "salleId"`);

    // ---------------------------------------------------------------- 4. plus de remplaçant sur la séance
    await q.query(`ALTER TABLE "seances" DROP COLUMN "remplacantId"`);

    // ---------------------------------------------------------------- 5. bureau rattaché à l'étudiant
    await q.query(`ALTER TABLE "bureaux_de_classe" ADD "etudiantId" text`);
    await q.query(`UPDATE "bureaux_de_classe" b SET "etudiantId" = i."etudiantId" FROM "inscriptions" i WHERE i."id" = b."inscriptionId"`);
    // La classe et l'année du mandat se retrouvent par la date d'élection : elle doit tomber dans l'année de l'inscription.
    await exiger(
      `SELECT COUNT(*) AS n FROM "bureaux_de_classe" b JOIN "inscriptions" i ON i."id" = b."inscriptionId" JOIN "annees_academiques" a ON a."id" = i."anneeId"
       WHERE b."dateElection" < a."dateDebut" OR b."dateElection" > a."dateFin"`,
      "Des élections au bureau sont datées hors de l'année de l'inscription de l'élu",
    );
    await q.query(`ALTER TABLE "bureaux_de_classe" DROP COLUMN "inscriptionId"`);
    await q.query(`ALTER TABLE "bureaux_de_classe" ALTER COLUMN "etudiantId" SET NOT NULL`);
    await q.query(`CREATE INDEX "IDX_762a6488e53d004f970f15f789" ON "bureaux_de_classe" ("etudiantId")`);
    await q.query(`CREATE UNIQUE INDEX "UQ_bureaux_election" ON "bureaux_de_classe" ("etudiantId", "role", "dateElection")`);

    // ---------------------------------------------------------------- clés étrangères
    for (const fk of [
      `"semestres" ADD CONSTRAINT "FK_24ea38b9ad805bfb42497d6105d" FOREIGN KEY ("parcoursId") REFERENCES "parcours"("id") ON DELETE RESTRICT`,
      `"unites_enseignement_semestres" ADD CONSTRAINT "FK_9ad56cf601c59dea822886fcac9" FOREIGN KEY ("uniteId") REFERENCES "unites_enseignement"("id") ON DELETE CASCADE`,
      `"unites_enseignement_semestres" ADD CONSTRAINT "FK_fe26ce055962d7ee9f302695a10" FOREIGN KEY ("semestreId") REFERENCES "semestres"("id") ON DELETE RESTRICT`,
      `"classes" ADD CONSTRAINT "FK_0f1af24ba077ebb9d7536ba707f" FOREIGN KEY ("salleId") REFERENCES "salles"("id") ON DELETE RESTRICT`,
      `"bureaux_de_classe" ADD CONSTRAINT "FK_762a6488e53d004f970f15f789b" FOREIGN KEY ("etudiantId") REFERENCES "utilisateurs"("id") ON DELETE RESTRICT`,
    ]) await q.query(`ALTER TABLE ${fk} ON UPDATE NO ACTION`);
  }

  public async down(): Promise<void> {
    throw new Error("Migration irréversible : restaurez la sauvegarde faite avant l'alignement de la structure (pg_restore).");
  }
}
