import { Column, Entity, Index, PrimaryColumn } from "typeorm";

/** Niveau d'études (table `niveau` du modèle) : catalogue rempli par la migration (« niv_L1 » Licence 1 … « niv_M2 »
 * Master 2), en lecture seule dans l'API. `ordre` est le `rang` du modèle, unique. */
@Entity({ name: "niveaux" })
@Index("UQ_niveaux_ordre", ["ordre"], { unique: true })
export class NiveauEntity {
  @PrimaryColumn("text")
  id!: string;

  @Column("text")
  libelle!: string;

  /** `rang` du modèle. */
  @Column("integer")
  ordre!: number;

  @Column("text", { nullable: true })
  commentaire!: string | null;

  @Column("boolean", { default: true })
  actif!: boolean;
}
