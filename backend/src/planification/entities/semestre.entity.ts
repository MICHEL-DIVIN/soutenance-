import { Column, Entity, Index, JoinColumn, ManyToOne, PrimaryColumn, type Relation } from "typeorm";
import { ParcoursEntity } from "./parcours.entity.js";
import { TYPES_SEMESTRE, type TypeSemestre } from "./enums.js";

/**
 * Semestre d'un parcours (diagramme de classes : un parcours s'organise en semestres, numérotés de S1 à S10, deux par
 * niveau d'études, l'un impair, l'autre pair). Un numéro n'apparaît qu'une fois par parcours. Il n'y a plus de lien
 * vers le niveau : le niveau d'un semestre se déduit de son numéro (S1 et S2 en Licence 1, S3 et S4 en Licence 2…,
 * voir `ordreNiveauDuSemestre`). Les dates d'un semestre pour une année donnée sont dans `semestres_annees`.
 */
@Entity({ name: "semestres" })
@Index("UQ_semestres_parcours_numero", ["parcoursId", "numero"], { unique: true })
export class SemestreEntity {
  @PrimaryColumn("text")
  id!: string;

  @Column("integer")
  numero!: number;

  @Column({ type: "enum", enum: TYPES_SEMESTRE, enumName: "type_semestre" })
  type!: TypeSemestre;

  @Index()
  @Column("text")
  parcoursId!: string;

  @ManyToOne(() => ParcoursEntity, (p) => p.semestres, { onDelete: "RESTRICT", nullable: false })
  @JoinColumn({ name: "parcoursId" })
  // `Relation<>` : parcours et semestres se référencent (évite l'accès avant initialisation en ESM).
  parcours!: Relation<ParcoursEntity>;
}
