import { Check, Column, Entity, Index, JoinColumn, ManyToOne, OneToMany, PrimaryColumn, type Relation } from "typeorm";
import { FiliereEntity } from "./filiere.entity.js";
import { ParcoursNiveauEntity } from "./parcours-niveau.entity.js";

/** Parcours d'une filière (tronc commun ou spécialité) ; il couvre un ou plusieurs niveaux (`parcours_niveaux`).
 * Deux parcours d'une même filière ne portent jamais le même nom. */
@Entity({ name: "parcours" })
@Index("UQ_parcours_filiere_nom", ["filiereId", "nom"], { unique: true })
@Check("CHK_parcours_nom", `btrim("nom") <> ''`)
export class ParcoursEntity {
  @PrimaryColumn("text")
  id!: string;

  @Column("text")
  nom!: string;

  @Column("boolean", { default: false })
  troncCommun!: boolean;

  @Index()
  @Column("text")
  filiereId!: string;

  @ManyToOne(() => FiliereEntity, { onDelete: "RESTRICT", nullable: false })
  @JoinColumn({ name: "filiereId" })
  filiere!: FiliereEntity;

  @OneToMany(() => ParcoursNiveauEntity, (pn) => pn.parcours)
  // `Relation<>` : parcours et parcours_niveaux se référencent (évite l'accès avant initialisation en ESM).
  niveaux?: Relation<ParcoursNiveauEntity>[];
}
