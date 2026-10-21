import { Check, Column, Entity, Index, PrimaryColumn } from "typeorm";

@Entity({ name: "salles" })
@Index("UQ_salles_nom", { synchronize: false })
@Check("CHK_salles_nom", `btrim("nom") <> ''`)
@Check("CHK_salles_capacite", `"capacite" > 0`)
export class SalleEntity {
  @PrimaryColumn("text")
  id!: string;

  @Column("text")
  nom!: string;

  @Column("integer")
  capacite!: number;

  @Column("text")
  batiment!: string;
}
