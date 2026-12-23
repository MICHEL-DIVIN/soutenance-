import { Check, Column, Entity, Index, JoinColumn, ManyToOne, PrimaryColumn } from "typeorm";
import { FiliereEntity } from "./filiere.entity.js";
import { CycleEntity } from "./cycle.entity.js";
import { NiveauEntity } from "./niveau.entity.js";
import { ParcoursEntity } from "./parcours.entity.js";
import { TYPES_SEMESTRE, type TypeSemestre } from "./enums.js";

/**
 * Semestre du catalogue (table `semestre` du modèle) : il relève d'une filière, d'un cycle et d'un niveau
 * (obligatoires) et, facultativement, d'un parcours (sinon il vaut pour toute la filière à ce niveau). `numero` est le
 * `rang` (S1 à S10), `type` la `parite` (impair ou pair). Code unique. Ses dates, pour une année, sont dans
 * `semestres_annees`.
 */
@Entity({ name: "semestres" })
@Index("UQ_semestres_code", ["code"], { unique: true })
@Check("CHK_semestres_numero", `"numero" BETWEEN 1 AND 10`)
export class SemestreEntity {
  @PrimaryColumn("text")
  id!: string;

  @Column("text")
  code!: string;

  @Column("text")
  libelle!: string;

  /** `rang` du modèle. */
  @Column("integer")
  numero!: number;

  /** `parite` du modèle. */
  @Column({ type: "enum", enum: TYPES_SEMESTRE, enumName: "type_semestre" })
  type!: TypeSemestre;

  @Column("boolean", { default: true })
  actif!: boolean;

  @Index()
  @Column("text")
  filiereId!: string;

  @ManyToOne(() => FiliereEntity, { onDelete: "RESTRICT", nullable: false })
  @JoinColumn({ name: "filiereId" })
  filiere!: FiliereEntity;

  @Index()
  @Column("text")
  cycleId!: string;

  @ManyToOne(() => CycleEntity, { onDelete: "RESTRICT", nullable: false })
  @JoinColumn({ name: "cycleId" })
  cycle!: CycleEntity;

  @Index()
  @Column("text")
  niveauId!: string;

  @ManyToOne(() => NiveauEntity, { onDelete: "RESTRICT", nullable: false })
  @JoinColumn({ name: "niveauId" })
  niveau!: NiveauEntity;

  @Index()
  @Column("text", { nullable: true })
  parcoursId!: string | null;

  @ManyToOne(() => ParcoursEntity, { onDelete: "SET NULL", nullable: true })
  @JoinColumn({ name: "parcoursId" })
  parcours!: ParcoursEntity | null;
}
