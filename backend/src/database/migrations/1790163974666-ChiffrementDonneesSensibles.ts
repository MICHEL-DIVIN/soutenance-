import { MigrationInterface, QueryRunner } from "typeorm";
import { chiffrer, chiffrerDeterministe, dechiffrer } from "../../common/util/chiffrement.js";

type LigneUtilisateur = { id: string; nom: string; prenom: string; contact: string; dateNaissance: string | null };
type LigneParent = { id: string; nom: string; prenom: string; contact: string };

/**
 * Chiffre au repos les données d'identité déjà en base (`nom`/`prenom`/`contact` sur `utilisateurs` et
 * `parents`, `dateNaissance` sur `utilisateurs`) - voir `common/util/chiffrement.ts` pour le détail des deux
 * modes utilisés (non déterministe pour nom/prénom/date, déterministe pour `contact`, recherché par égalité).
 *
 * Migration de DONNÉES, pas seulement de schéma : `up()` lit chaque ligne, la chiffre avec `CIRAS_CLE_CHIFFREMENT`
 * (doit être définie dans l'environnement qui exécute la migration), et la réécrit. À ne JAMAIS rejouer sur des
 * données déjà chiffrées avec la même clé (rechiffrerait un chiffré comme s'il était en clair, corrompant la
 * donnée) - le suivi normal des migrations de TypeORM (table `migrations`) empêche déjà une double exécution
 * tant qu'on ne force pas un revert suivi d'un re-run.
 *
 * `dateNaissance` passe de `date` à `text` : une colonne `date` ne peut pas contenir un chiffré, qui n'est plus
 * une date valide pour Postgres.
 */
export class ChiffrementDonneesSensibles1790163974666 implements MigrationInterface {
  name = "ChiffrementDonneesSensibles1790163974666";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "utilisateurs" ALTER COLUMN "dateNaissance" TYPE text USING "dateNaissance"::text`);

    const utilisateurs = (await queryRunner.query(`SELECT "id", "nom", "prenom", "contact", "dateNaissance" FROM "utilisateurs"`)) as LigneUtilisateur[];
    for (const u of utilisateurs) {
      await queryRunner.query(`UPDATE "utilisateurs" SET "nom" = $1, "prenom" = $2, "contact" = $3, "dateNaissance" = $4 WHERE "id" = $5`, [
        chiffrer(u.nom),
        chiffrer(u.prenom),
        chiffrerDeterministe(u.contact),
        u.dateNaissance === null ? null : chiffrer(u.dateNaissance),
        u.id,
      ]);
    }

    const parents = (await queryRunner.query(`SELECT "id", "nom", "prenom", "contact" FROM "parents"`)) as LigneParent[];
    for (const p of parents) {
      await queryRunner.query(`UPDATE "parents" SET "nom" = $1, "prenom" = $2, "contact" = $3 WHERE "id" = $4`, [chiffrer(p.nom), chiffrer(p.prenom), chiffrerDeterministe(p.contact), p.id]);
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    const utilisateurs = (await queryRunner.query(`SELECT "id", "nom", "prenom", "contact", "dateNaissance" FROM "utilisateurs"`)) as LigneUtilisateur[];
    for (const u of utilisateurs) {
      await queryRunner.query(`UPDATE "utilisateurs" SET "nom" = $1, "prenom" = $2, "contact" = $3, "dateNaissance" = $4 WHERE "id" = $5`, [
        dechiffrer(u.nom),
        dechiffrer(u.prenom),
        dechiffrer(u.contact),
        u.dateNaissance === null ? null : dechiffrer(u.dateNaissance),
        u.id,
      ]);
    }

    const parents = (await queryRunner.query(`SELECT "id", "nom", "prenom", "contact" FROM "parents"`)) as LigneParent[];
    for (const p of parents) {
      await queryRunner.query(`UPDATE "parents" SET "nom" = $1, "prenom" = $2, "contact" = $3 WHERE "id" = $4`, [dechiffrer(p.nom), dechiffrer(p.prenom), dechiffrer(p.contact), p.id]);
    }

    await queryRunner.query(`ALTER TABLE "utilisateurs" ALTER COLUMN "dateNaissance" TYPE date USING "dateNaissance"::date`);
  }
}
