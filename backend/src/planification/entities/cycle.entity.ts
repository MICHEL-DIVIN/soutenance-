import { Check, Column, Entity, Index, PrimaryColumn } from "typeorm";

/** Cycle d'études (Licence, Master) : il regroupe des filières. Nom unique. */
@Entity({ name: "cycles" })
@Index("UQ_cycles_nom", ["nom"], { unique: true })
@Check("CHK_cycles_nom", `btrim("nom") <> ''`)
export class CycleEntity {
  @PrimaryColumn("text")
  id!: string;

  @Column("text")
  nom!: string;
}
