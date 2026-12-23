import { Check, Column, Entity, Index, PrimaryColumn } from "typeorm";

/** Filière (Informatique, Réseaux et télécoms…) : table `filiere` du modèle. Code unique. Elle ne dépend plus d'un
 * cycle : le cycle se porte sur le parcours, la classe, le semestre et l'UE. */
@Entity({ name: "filieres" })
@Index("UQ_filieres_code", ["code"], { unique: true })
@Check("CHK_filieres_nom", `btrim("nom") <> ''`)
export class FiliereEntity {
  @PrimaryColumn("text")
  id!: string;

  @Column("text")
  code!: string;

  /** `libelle` du modèle. */
  @Column("text")
  nom!: string;

  @Column("text", { nullable: true })
  commentaire!: string | null;

  @Column("boolean", { default: true })
  actif!: boolean;
}
