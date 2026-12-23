import { Check, Column, Entity, Exclusion, Index, PrimaryColumn } from "typeorm";

/** Année académique (table `annee_academique` du modèle) : libellé unique, dates d'ouverture et de clôture, année en
 * cours (une seule à la fois), reconductible (ses UE peuvent être reconduites l'année suivante). Ajout d'eduKa : deux
 * années ne se chevauchent jamais, et l'archivage par l'administrateur (RG44). */
@Entity({ name: "annees_academiques" })
@Index("UQ_annees_libelle", { synchronize: false })
@Index("UQ_annees_en_cours", { synchronize: false })
@Check("CHK_annees_dates", `"dateFin" >= "dateDebut"`)
@Exclusion("EXCL_annees_periode", `USING gist (daterange("dateDebut", "dateFin", '[]') WITH &&)`)
export class AnneeAcademiqueEntity {
  @PrimaryColumn("text")
  id!: string;

  @Column("text")
  libelle!: string;

  /** `date_ouverture` du modèle. */
  @Column("date")
  dateDebut!: string;

  /** `date_cloture` du modèle. */
  @Column("date")
  dateFin!: string;

  /** Année en cours : au plus une (index unique partiel `UQ_annees_en_cours`). */
  @Column("boolean", { default: false })
  enCours!: boolean;

  @Column("boolean", { default: false })
  reconductible!: boolean;

  /** Archivée par l'administrateur : une année terminée qui ne se modifie plus (RG44). */
  @Column("timestamptz", { nullable: true })
  archiveeLe?: Date | null;

  @Column("text", { nullable: true })
  archiveePar?: string | null;
}
