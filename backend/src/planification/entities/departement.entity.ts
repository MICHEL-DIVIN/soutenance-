import { Column, Entity, Index, PrimaryColumn } from "typeorm";

@Entity({ name: "departements" })
export class DepartementEntity {
  @PrimaryColumn("text")
  id!: string;

  @Column("text")
  nom!: string;

  @Index({ unique: true })
  @Column("text")
  code!: string;
}
