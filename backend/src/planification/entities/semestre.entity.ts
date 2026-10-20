import { Check, Column, Entity, Index, JoinColumn, ManyToOne, PrimaryColumn } from "typeorm";
import { AnneeAcademiqueEntity } from "./annee-academique.entity.js";

/** Libellé unique dans son année ; inclusion dans l'année et non-chevauchement contrôlés par le service. */
@Entity({ name: "semestres" })
@Index("UQ_semestres_libelle", { synchronize: false })
@Check("CHK_semestres_dates", `"dateFin" >= "dateDebut"`)
export class SemestreEntity {
  @PrimaryColumn("text")
  id!: string;

  @Index()
  @Column("text")
  anneeId!: string;

  @ManyToOne(() => AnneeAcademiqueEntity, { onDelete: "CASCADE", nullable: false })
  @JoinColumn({ name: "anneeId" })
  annee!: AnneeAcademiqueEntity;

  @Column("text")
  libelle!: string;

  @Column("date")
  dateDebut!: string;

  @Column("date")
  dateFin!: string;
}
