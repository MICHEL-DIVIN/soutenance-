import { Check, Column, Entity, Index, JoinColumn, ManyToOne, PrimaryColumn } from "typeorm";
import { FiliereEntity } from "./filiere.entity.js";
import { CycleEntity } from "./cycle.entity.js";

/** Parcours (table `parcours` du modèle) : il relève d'une filière (obligatoire) et, facultativement, d'un cycle.
 * Code unique. Il ne « possède » plus de semestres : un semestre peut le désigner (facultatif). */
@Entity({ name: "parcours" })
@Index("UQ_parcours_code", ["code"], { unique: true })
@Check("CHK_parcours_nom", `btrim("nom") <> ''`)
export class ParcoursEntity {
  @PrimaryColumn("text")
  id!: string;

  @Column("text")
  code!: string;

  /** `libelle` du modèle. */
  @Column("text")
  nom!: string;

  /** Ajout d'eduKa (hors modèle) : parcours de tronc commun. */
  @Column("boolean", { default: false })
  troncCommun!: boolean;

  @Column("text", { nullable: true })
  commentaire!: string | null;

  @Column("boolean", { default: true })
  actif!: boolean;

  @Index()
  @Column("text")
  filiereId!: string;

  @ManyToOne(() => FiliereEntity, { onDelete: "RESTRICT", nullable: false })
  @JoinColumn({ name: "filiereId" })
  filiere!: FiliereEntity;

  @Index()
  @Column("text", { nullable: true })
  cycleId!: string | null;

  @ManyToOne(() => CycleEntity, { onDelete: "SET NULL", nullable: true })
  @JoinColumn({ name: "cycleId" })
  cycle!: CycleEntity | null;
}
