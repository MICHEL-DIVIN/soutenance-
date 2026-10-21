import { Check, Column, Entity, Index, JoinColumn, ManyToOne, PrimaryColumn } from "typeorm";
import { UeEntity } from "./ue.entity.js";

/** Deux chapitres frères (même UE, même parent) ne portent jamais le même titre. */
@Entity({ name: "chapitres" })
@Index("UQ_chapitres_titre", { synchronize: false })
@Check("CHK_chapitres_titre", `btrim("titre") <> ''`)
@Check("CHK_chapitres_parent", `"parentId" IS NULL OR "parentId" <> "id"`)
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
