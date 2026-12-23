import { Column, Entity, Index, JoinColumn, ManyToOne, PrimaryColumn } from "typeorm";
import { NiveauEntity } from "./niveau.entity.js";
import { TYPES_SEMESTRE, type TypeSemestre } from "./enums.js";

/**
 * Semestre du cursus LMD : catalogue fixe rempli par la migration (« sem_S1 » … « sem_S10 »), en lecture seule dans
 * l'API. S1 et S2 sont en Licence 1, S3 et S4 en Licence 2… (niveau d'ordre ⌈numero/2⌉) ; impair ou pair selon le
 * numéro. Les dates d'un semestre pour une année donnée sont dans `semestres_annees` (`SemestreAnneeEntity`).
 */
@Entity({ name: "semestres" })
@Index("UQ_semestres_numero", ["numero"], { unique: true })
export class SemestreEntity {
  @PrimaryColumn("text")
  id!: string;

  @Column("integer")
  numero!: number;

  @Column({ type: "enum", enum: TYPES_SEMESTRE, enumName: "type_semestre" })
  type!: TypeSemestre;

  @Index()
  @Column("text")
  niveauId!: string;

  @ManyToOne(() => NiveauEntity, { onDelete: "RESTRICT", nullable: false })
  @JoinColumn({ name: "niveauId" })
  niveau!: NiveauEntity;
}
