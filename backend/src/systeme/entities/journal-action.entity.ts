import { Column, Entity, Index, PrimaryColumn } from "typeorm";

/**
 * Journal des actions sensibles (CU44, RG41). Une ligne par action : qui, quand, quoi, sur quel compte ou objet.
 * Jamais modifié ni effacé : un déclencheur PostgreSQL refuse UPDATE et DELETE (migration SystemeAdministration).
 * L'auteur est recopié en clair (identifiant et nom) et sans clé étrangère, pour que la trace survive à la
 * suppression du compte qui l'a laissée.
 */
@Entity({ name: "journal_actions" })
export class JournalActionEntity {
  @PrimaryColumn({ type: "text", primaryKeyConstraintName: "PK_journal_actions" })
  id!: string;

  @Index("IDX_journal_actions_date")
  @Column("timestamptz", { default: () => "now()" })
  date!: Date;

  @Column("text", { nullable: true })
  auteurId!: string | null;

  /** « ADMIN (Admin Système) » ; « système » pour un traitement automatique. */
  @Column("text")
  auteur!: string;

  @Index("IDX_journal_actions_action")
  @Column("text")
  action!: string;

  /** Compte ou objet visé, sous une forme lisible (identifiant, libellé d'année...). */
  @Column("text", { nullable: true })
  cible!: string | null;

  /** Précision lisible : ancienne et nouvelle valeur, motif... Jamais de mot de passe ni de code. */
  @Column("text", { nullable: true })
  details!: string | null;
}
