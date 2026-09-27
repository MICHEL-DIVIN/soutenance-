import { MigrationInterface, QueryRunner } from "typeorm";
import { chiffrer, dechiffrer } from "../../common/util/chiffrement.js";

type ValeurChiffrable = { id: string; valeur: string | null };
type LigneSms = { id: string; destinataire: string; message: string };

/** Protège les autres textes sensibles déjà stockés et ajoute le frein de connexion par compte. */
export class ProtectionDonneesAuthentification1790467300000 implements MigrationInterface {
  name = "ProtectionDonneesAuthentification1790467300000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "utilisateurs" ADD "echecsConnexion" integer NOT NULL DEFAULT 0`);
    await queryRunner.query(`ALTER TABLE "utilisateurs" ADD "derniereTentativeConnexionEchouee" TIMESTAMP WITH TIME ZONE`);
    await queryRunner.query(`ALTER TABLE "utilisateurs" ADD "connexionBloqueeJusqua" TIMESTAMP WITH TIME ZONE`);

    for (const table of ["codes_verification", "fiches_de_cours"] as const) {
      const colonne = table === "codes_verification" ? "nouveauContact" : "motifContestation";
      const lignes = (await queryRunner.query(`SELECT "id", "${colonne}" AS "valeur" FROM "${table}" WHERE "${colonne}" IS NOT NULL`)) as ValeurChiffrable[];
      for (const ligne of lignes) {
        await queryRunner.query(`UPDATE "${table}" SET "${colonne}" = $1 WHERE "id" = $2`, [chiffrer(ligne.valeur!), ligne.id]);
      }
    }

    const smsExistants = (await queryRunner.query(`SELECT "id", "destinataire", "message" FROM "envois_sms"`)) as LigneSms[];
    for (const sms of smsExistants) {
      await queryRunner.query(`UPDATE "envois_sms" SET "destinataire" = $1, "message" = $2 WHERE "id" = $3`, [chiffrer(sms.destinataire), chiffrer(sms.message), sms.id]);
    }

    // Les OTP historiques ont un SHA-256 non secret; ils sont révoqués lors du changement d'algorithme.
    await queryRunner.query(`UPDATE "codes_verification" SET "utilise" = true WHERE "utilise" = false`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    for (const table of ["codes_verification", "fiches_de_cours"] as const) {
      const colonne = table === "codes_verification" ? "nouveauContact" : "motifContestation";
      const lignes = (await queryRunner.query(`SELECT "id", "${colonne}" AS "valeur" FROM "${table}" WHERE "${colonne}" IS NOT NULL`)) as ValeurChiffrable[];
      for (const ligne of lignes) {
        await queryRunner.query(`UPDATE "${table}" SET "${colonne}" = $1 WHERE "id" = $2`, [dechiffrer(ligne.valeur!), ligne.id]);
      }
    }

    const smsExistants = (await queryRunner.query(`SELECT "id", "destinataire", "message" FROM "envois_sms"`)) as LigneSms[];
    for (const sms of smsExistants) {
      await queryRunner.query(`UPDATE "envois_sms" SET "destinataire" = $1, "message" = $2 WHERE "id" = $3`, [dechiffrer(sms.destinataire), dechiffrer(sms.message), sms.id]);
    }

    await queryRunner.query(`ALTER TABLE "utilisateurs" DROP COLUMN "connexionBloqueeJusqua"`);
    await queryRunner.query(`ALTER TABLE "utilisateurs" DROP COLUMN "derniereTentativeConnexionEchouee"`);
    await queryRunner.query(`ALTER TABLE "utilisateurs" DROP COLUMN "echecsConnexion"`);
    // Les OTP révoqués lors du changement de format de leur empreinte ne sont volontairement pas réactivés.
  }
}
