import { Check, Column, Entity, Index, PrimaryColumn } from "typeorm";

/** Cycle d'études (Licence, Master) : table `cycle` du modèle (code unique, libellé, nombre d'années). Il qualifie les
 * parcours (facultatif), les classes (facultatif), les semestres et les UE (obligatoire). */
@Entity({ name: "cycles" })
@Index("UQ_cycles_code", ["code"], { unique: true })
@Check("CHK_cycles_nom", `btrim("nom") <> ''`)
@Check("CHK_cycles_nb_annees", `"nbAnnees" > 0`)
export class CycleEntity {
  @PrimaryColumn("text")
  id!: string;

  @Column("text")
  code!: string;

  /** `libelle` du modèle. */
  @Column("text")
  nom!: string;

  @Column("integer")
  nbAnnees!: number;

  @Column("text", { nullable: true })
  commentaire!: string | null;

  @Column("boolean", { default: true })
  actif!: boolean;
}
