import { Check, Column, Entity, Exclusion, Index, PrimaryColumn } from "typeorm";

/** Libellé unique, fin jamais avant le début, et jamais deux années qui se chevauchent : « l'année courante » doit
 * toujours désigner une seule année (voir `periodeCourante`). */
@Entity({ name: "annees_academiques" })
@Index("UQ_annees_libelle", { synchronize: false })
@Check("CHK_annees_dates", `"dateFin" >= "dateDebut"`)
@Exclusion("EXCL_annees_periode", `USING gist (daterange("dateDebut", "dateFin", '[]') WITH &&)`)
export class AnneeAcademiqueEntity {
  @PrimaryColumn("text")
  id!: string;

  @Column("text")
  libelle!: string;

  @Column("date")
  dateDebut!: string;

  @Column("date")
  dateFin!: string;

  /** Archivée par le super administrateur (CU48) : une année terminée qui ne se modifie plus (RG44). */
  @Column("timestamptz", { nullable: true })
  archiveeLe?: Date | null;

  @Column("text", { nullable: true })
  archiveePar?: string | null;
}
