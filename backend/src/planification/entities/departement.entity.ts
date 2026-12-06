import { Check, Column, Entity, Index, PrimaryColumn } from "typeorm";

/** Nom unique sans tenir compte de la casse ni des espaces (index sur expression, créé par la migration
 * IntegriteDonnees - `synchronize: false` : TypeORM ne sait pas le décrire, il ne doit pas le supprimer). */
@Entity({ name: "departements" })
@Index("UQ_departements_nom", { synchronize: false })
@Check("CHK_departements_nom", `btrim("nom") <> ''`)
export class DepartementEntity {
  @PrimaryColumn("text")
  id!: string;

  @Column("text")
  nom!: string;

  @Index({ unique: true })
  @Column("text")
  code!: string;
}
