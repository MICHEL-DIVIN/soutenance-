import { Check, Column, Entity, Index, PrimaryColumn } from "typeorm";

/** Salle (table `salle` du modèle) : code unique, libellé, nombre de places. Une salle est attribuée à une classe pour
 * une année (`classes_annees.salleId`). */
@Entity({ name: "salles" })
@Index("UQ_salles_code", { synchronize: false })
@Check("CHK_salles_nom", `btrim("nom") <> ''`)
@Check("CHK_salles_code", `btrim("code") <> ''`)
@Check("CHK_salles_capacite", `"capacite" > 0`)
export class SalleEntity {
  @PrimaryColumn("text")
  id!: string;

  @Column("text")
  code!: string;

  /** `libelle` du modèle. */
  @Column("text")
  nom!: string;

  /** `nb_places` du modèle. */
  @Column("integer")
  capacite!: number;

  @Column("text", { nullable: true })
  commentaire!: string | null;

  @Column("boolean", { default: true })
  actif!: boolean;
}
