import { Check, Column, Entity, Index, JoinColumn, ManyToOne, PrimaryColumn } from "typeorm";
import { EnseignantEntity } from "../../identity/entities/enseignant.entity.js";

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

  /** Chef de département : un enseignant rattaché à ce département (contrôlé par `StructureService`). Simple
   * information, aucun droit en plus. Repasse à `null` si son compte est supprimé. */
  @Column("text", { nullable: true })
  chefId!: string | null;

  @ManyToOne(() => EnseignantEntity, { onDelete: "SET NULL", nullable: true })
  @JoinColumn({ name: "chefId" })
  chef!: EnseignantEntity | null;
}
