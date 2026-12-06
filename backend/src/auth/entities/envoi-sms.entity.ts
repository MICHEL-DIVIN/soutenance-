import { Column, CreateDateColumn, Entity, PrimaryColumn } from "typeorm";
import { transformerChiffre } from "../../common/util/transformer-chiffre.js";

export const OBJET_SMS = ["absence", "regularisation", "mot_de_passe_temporaire", "code_verification", "compte", "changement_telephone", "message_scolarite"] as const;
export type ObjetSms = (typeof OBJET_SMS)[number];

export const STATUT_ENVOI_SMS = ["en_attente", "envoye", "echec", "non_configure", "bloque", "simule"] as const;
export type StatutEnvoiSms = (typeof STATUT_ENVOI_SMS)[number];

/**
 * File d'attente SMS durable (« outbox ») - porte `EnvoiSms` de `lib/server/db.ts`. En Phase 1, seul l'envoi
 * immédiat (avec 1er essai synchrone pour les flux critiques - création d'enseignant, mot de passe oublié)
 * est implémenté ; le drainage périodique des envois `en_attente`/en échec transitoire (retries avec backoff
 * `[30s, 2min, 10min]`, identique à `lib/server/notifications.ts`) est ajouté par `SchedulerModule` en Phase 3.
 */
@Entity({ name: "envois_sms" })
export class EnvoiSmsEntity {
  @PrimaryColumn("text")
  id!: string;

  @CreateDateColumn({ type: "timestamptz" })
  date!: Date;

  @Column("text", { transformer: transformerChiffre })
  destinataire!: string;

  @Column("text", { transformer: transformerChiffre })
  message!: string;

  @Column({ type: "enum", enum: OBJET_SMS, enumName: "objet_sms" })
  objet!: ObjetSms;

  @Column("text", { nullable: true })
  etudiantId!: string | null;

  @Column({ type: "enum", enum: STATUT_ENVOI_SMS, enumName: "statut_envoi_sms", default: "en_attente" })
  statut!: StatutEnvoiSms;

  @Column("integer", { default: 0 })
  tentatives!: number;

  @Column("timestamptz", { nullable: true })
  prochaineTentative!: Date | null;

  @Column("timestamptz", { nullable: true })
  envoyeLe!: Date | null;

  @Column("text", { nullable: true })
  idExterne!: string | null;

  @Column("text", { nullable: true })
  erreur!: string | null;
}
