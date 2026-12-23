import { Check, Column, Entity, Index, JoinColumn, ManyToOne, PrimaryColumn, type Relation } from "typeorm";
import { AnneeAcademiqueEntity } from "./annee-academique.entity.js";
import { UniteEnseignementEntity } from "./unite-enseignement.entity.js";
import { transformerDecimal } from "./decimal.js";

/**
 * Une UE du catalogue ouverte pour une année (table `ue_annee` du modèle) : crédits de l'année, reconduite ou non
 * depuis l'année précédente, ajustements de l'année (JSON libre). Une UE n'est ouverte qu'une fois par année ; ses
 * ECUE ne se programment pour une année que si l'UE y est ouverte.
 */
@Entity({ name: "ues_annees" })
@Index("UQ_ues_annees_unite_annee", ["uniteId", "anneeId"], { unique: true })
@Check("CHK_ues_annees_credits", `"nbCredits" >= 0 AND "creditsDisponibles" >= 0`)
export class UeAnneeEntity {
  @PrimaryColumn("text")
  id!: string;

  @Column("numeric", { precision: 5, scale: 2, default: 0, transformer: transformerDecimal })
  nbCredits!: number;

  @Column("numeric", { precision: 5, scale: 2, default: 0, transformer: transformerDecimal })
  creditsDisponibles!: number;

  @Column("boolean", { default: false })
  reconduite!: boolean;

  @Column("jsonb", { nullable: true })
  ajustements!: Record<string, unknown> | null;

  @Index()
  @Column("text")
  uniteId!: string;

  @ManyToOne(() => UniteEnseignementEntity, { onDelete: "RESTRICT", nullable: false })
  @JoinColumn({ name: "uniteId" })
  unite!: Relation<UniteEnseignementEntity>;

  @Index()
  @Column("text")
  anneeId!: string;

  @ManyToOne(() => AnneeAcademiqueEntity, { onDelete: "CASCADE", nullable: false })
  @JoinColumn({ name: "anneeId" })
  annee!: AnneeAcademiqueEntity;
}
