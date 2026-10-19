import { MigrationInterface, QueryRunner } from "typeorm";

/** CU21bis — nouvel objet SMS pour l'envoi libre d'un message par la Scolarité à un parent, en complément des
 * notifications automatiques (absence/régularisation). Ajout de valeur d'enum seulement, sans effet rétroactif. */
export class MessageLibreScolariteParents1790467500000 implements MigrationInterface {
  name = "MessageLibreScolariteParents1790467500000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TYPE "public"."objet_sms" ADD VALUE IF NOT EXISTS 'message_scolarite'`);
  }

  public async down(): Promise<void> {
    // Postgres ne permet pas de retirer une valeur d'enum : rien à défaire (les éventuels envois déjà journalisés
    // avec cet objet restent lisibles, comme pour toute autre valeur historique).
  }
}
