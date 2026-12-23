import { Column, Entity, Index, PrimaryColumn } from "typeorm";

/** Niveau d'études : catalogue fixe rempli par la migration (« niv_L1 » Licence 1 … « niv_M2 » Master 2, ordre 1 à 5),
 * en lecture seule dans l'API. */
@Entity({ name: "niveaux" })
@Index("UQ_niveaux_libelle", ["libelle"], { unique: true })
export class NiveauEntity {
  @PrimaryColumn("text")
  id!: string;

  @Column("text")
  libelle!: string;

  @Column("integer")
  ordre!: number;
}
