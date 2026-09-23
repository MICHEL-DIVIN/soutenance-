import { Column, Entity, PrimaryColumn } from "typeorm";

@Entity({ name: "salles" })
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
