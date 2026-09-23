import { Column, Entity, PrimaryColumn } from "typeorm";

@Entity({ name: "annees_academiques" })
export class AnneeAcademiqueEntity {
  @PrimaryColumn("text")
  id!: string;

  @Column("text")
  libelle!: string;

  @Column("date")
  dateDebut!: string;

  @Column("date")
  dateFin!: string;
}
