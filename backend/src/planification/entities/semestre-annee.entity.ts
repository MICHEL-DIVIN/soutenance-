import { Check, Column, Entity, Index, JoinColumn, ManyToOne, PrimaryColumn } from "typeorm";
import { AnneeAcademiqueEntity } from "./annee-academique.entity.js";
import { SemestreEntity } from "./semestre.entity.js";

/**
 * Un semestre du catalogue tenu au cours d'une année académique, avec ses dates : c'est l'unité de publication de
 * l'emploi du temps (`POST /semestres-annees/:id/publication`). Un même semestre n'apparaît qu'une fois par année ;
 * ses dates tiennent dans l'année (contrôlé par `StructureService`).
 */
@Entity({ name: "semestres_annees" })
@Index("UQ_semestres_annees_annee_semestre", ["anneeId", "semestreId"], { unique: true })
@Check("CHK_semestres_annees_dates", `"dateFin" >= "dateDebut"`)
export class SemestreAnneeEntity {
  @PrimaryColumn("text")
  id!: string;

  @Index()
  @Column("text")
  anneeId!: string;

  @ManyToOne(() => AnneeAcademiqueEntity, { onDelete: "CASCADE", nullable: false })
  @JoinColumn({ name: "anneeId" })
  annee!: AnneeAcademiqueEntity;

  @Index()
  @Column("text")
  semestreId!: string;

  @ManyToOne(() => SemestreEntity, { onDelete: "RESTRICT", nullable: false })
  @JoinColumn({ name: "semestreId" })
  semestre!: SemestreEntity;

  @Column("date")
  dateDebut!: string;

  @Column("date")
  dateFin!: string;
}
