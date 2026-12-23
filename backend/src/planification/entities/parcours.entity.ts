import { Check, Column, Entity, Index, JoinColumn, ManyToOne, OneToMany, PrimaryColumn, type Relation } from "typeorm";
import { FiliereEntity } from "./filiere.entity.js";
import { SemestreEntity } from "./semestre.entity.js";

/** Parcours d'une filière (tronc commun ou spécialité) ; il s'organise en semestres (`semestres.parcoursId`).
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

  @OneToMany(() => SemestreEntity, (s) => s.parcours)
  // `Relation<>` : parcours et semestres se référencent (évite l'accès avant initialisation en ESM).
  semestres?: Relation<SemestreEntity>[];
}
