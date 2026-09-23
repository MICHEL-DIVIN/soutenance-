import { Column, Entity, Index, JoinColumn, ManyToOne, PrimaryColumn } from "typeorm";
import { AnneeAcademiqueEntity } from "./annee-academique.entity.js";

@Entity({ name: "semestres" })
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
