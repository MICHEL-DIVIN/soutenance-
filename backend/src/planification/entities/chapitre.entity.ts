import { Column, Entity, Index, JoinColumn, ManyToOne, PrimaryColumn } from "typeorm";
import { UeEntity } from "./ue.entity.js";

@Entity({ name: "chapitres" })
export class ChapitreEntity {
  @PrimaryColumn("text")
  id!: string;

  @Index()
  @Column("text")
  ueId!: string;

  @ManyToOne(() => UeEntity, { onDelete: "CASCADE", nullable: false })
  @JoinColumn({ name: "ueId" })
  ue!: UeEntity;

  @Column("text", { nullable: true })
  parentId!: string | null;

  /** Auto-référence (arborescence de chapitres) — supprimer un chapitre parent supprime ses sous-chapitres. */
  @ManyToOne(() => ChapitreEntity, { onDelete: "CASCADE", nullable: true })
  @JoinColumn({ name: "parentId" })
  parent!: ChapitreEntity | null;

  @Column("text")
  titre!: string;

  @Column("text")
  objectifPedagogique!: string;

  @Column("integer")
  ordre!: number;
}
