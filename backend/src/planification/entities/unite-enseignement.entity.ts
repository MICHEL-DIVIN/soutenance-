import { Check, Column, Entity, Index, JoinColumn, ManyToOne, PrimaryColumn } from "typeorm";
import { DepartementEntity } from "./departement.entity.js";

/**
 * Unité d'enseignement (UE) : regroupe un ou plusieurs ECUE (RG3) ; un ECUE appartient à une seule UE.
 * Les ECUE gardent dans la base leur nom technique d'origine, `ues` (`UeEntity`) ; la table des UE est
 * `unites_enseignement`. Nom unique sans tenir compte de la casse ni des espaces (index sur expression,
 * créé par la migration UniteEnseignement).
 */
@Entity({ name: "unites_enseignement" })
@Index("UQ_unites_enseignement_nom", { synchronize: false })
@Check("CHK_unites_enseignement_nom", `btrim("nom") <> ''`)
export class UniteEnseignementEntity {
  @PrimaryColumn("text")
  id!: string;

  @Column("text")
  nom!: string;

  @Index({ unique: true })
  @Column("text")
  code!: string;

  @Index()
  @Column("text")
  departementId!: string;

  @ManyToOne(() => DepartementEntity, { onDelete: "RESTRICT", nullable: false })
  @JoinColumn({ name: "departementId" })
  departement!: DepartementEntity;
}
