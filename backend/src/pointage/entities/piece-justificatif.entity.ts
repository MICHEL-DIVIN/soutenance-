import { Column, CreateDateColumn, Entity, Index, JoinColumn, ManyToOne, PrimaryColumn } from "typeorm";
import { PresenceEntity } from "./presence.entity.js";

/**
 * Une pièce (photo ou PDF) d'un justificatif d'absence : un justificatif en compte plusieurs (les deux faces d'un
 * certificat, plusieurs pages d'une ordonnance). Supprimées avec leur présence ; `ordre` conserve l'ordre de
 * dépôt (0 = pièce principale, celle que renvoie l'ancienne route à pièce unique).
 */
@Entity({ name: "pieces_justificatif" })
@Index("UQ_pieces_justificatif_ordre", ["presenceId", "ordre"], { unique: true })
export class PieceJustificatifEntity {
  @PrimaryColumn("text")
  id!: string;

  @Index("IDX_pieces_justificatif_presence")
  @Column("text")
  presenceId!: string;

  @ManyToOne(() => PresenceEntity, (p) => p.pieces, { onDelete: "CASCADE", nullable: false })
  @JoinColumn({ name: "presenceId", foreignKeyConstraintName: "FK_pieces_justificatif_presence" })
  presence!: PresenceEntity;

  /** Clé de stockage (voir `StorageModule`), jamais une URL publique directe. */
  @Column("text")
  chemin!: string;

  @Column("integer")
  ordre!: number;

  @CreateDateColumn({ type: "timestamptz" })
  creeLe!: Date;
}
