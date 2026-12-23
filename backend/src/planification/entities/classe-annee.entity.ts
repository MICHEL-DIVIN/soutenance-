import { Check, Column, Entity, Index, JoinColumn, ManyToOne, PrimaryColumn, type Relation } from "typeorm";
import { AnneeAcademiqueEntity } from "./annee-academique.entity.js";
import { ClasseEntity } from "./classe.entity.js";
import { SalleEntity } from "./salle.entity.js";

/**
 * Une classe du catalogue ouverte pour une année (table `classe_annee` du modèle) : libellé de l'année, effectif
 * maximal, salle attitrée (facultative ; une classe « itinérante » n'en a pas). C'est la classe d'une année que
 * désignent l'inscription, le créneau d'emploi du temps et le bureau de classe. Une classe n'est ouverte qu'une fois
 * par année.
 */
@Entity({ name: "classes_annees" })
@Index("UQ_classes_annees_classe_annee", ["classeId", "anneeId"], { unique: true })
@Check("CHK_classes_annees_libelle", `btrim("libelle") <> ''`)
@Check("CHK_classes_annees_effectif", `"effectifMax" >= 0`)
export class ClasseAnneeEntity {
  @PrimaryColumn("text")
  id!: string;

  @Column("text")
  libelle!: string;

  @Column("integer")
  effectifMax!: number;

  @Column("boolean", { default: true })
  actif!: boolean;

  /** Classe sans salle attitrée : elle change de salle selon les cours. */
  @Column("boolean", { default: false })
  itinerante!: boolean;

  @Index()
  @Column("text")
  classeId!: string;

  @ManyToOne(() => ClasseEntity, { onDelete: "RESTRICT", nullable: false })
  @JoinColumn({ name: "classeId" })
  classe!: Relation<ClasseEntity>;

  @Index()
  @Column("text")
  anneeId!: string;

  @ManyToOne(() => AnneeAcademiqueEntity, { onDelete: "RESTRICT", nullable: false })
  @JoinColumn({ name: "anneeId" })
  annee!: AnneeAcademiqueEntity;

  @Index()
  @Column("text", { nullable: true })
  salleId!: string | null;

  @ManyToOne(() => SalleEntity, { onDelete: "SET NULL", nullable: true })
  @JoinColumn({ name: "salleId" })
  salle!: SalleEntity | null;
}
