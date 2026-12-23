import { Check, Column, Entity, Index, JoinColumn, ManyToOne, PrimaryColumn } from "typeorm";
import { FiliereEntity } from "./filiere.entity.js";
import { CycleEntity } from "./cycle.entity.js";
import { NiveauEntity } from "./niveau.entity.js";
import { SemestreEntity } from "./semestre.entity.js";
import { ParcoursEntity } from "./parcours.entity.js";
import { transformerDecimal } from "./decimal.js";

/**
 * Unité d'enseignement du catalogue (table `ue` du modèle, table technique `unites_enseignement`) : elle relève d'une
 * filière, d'un cycle, d'un niveau et d'UN semestre (obligatoires), et facultativement d'un parcours. Elle regroupe
 * des ECUE (table technique `ues`). Code unique. Elle est ouverte pour une année par `ues_annees` (crédits de l'année).
 * Filière, cycle et niveau sont ceux de son semestre (contrôlé par `StructureService`).
 */
@Entity({ name: "unites_enseignement" })
@Index("UQ_unites_enseignement_code", ["code"], { unique: true })
@Check("CHK_unites_enseignement_nom", `btrim("nom") <> ''`)
@Check("CHK_unites_enseignement_credits", `"nbCredits" >= 0 AND "creditsDisponibles" >= 0`)
export class UniteEnseignementEntity {
  @PrimaryColumn("text")
  id!: string;

  @Column("text")
  code!: string;

  /** `libelle` du modèle. */
  @Column("text")
  nom!: string;

  @Column("numeric", { precision: 5, scale: 2, default: 0, transformer: transformerDecimal })
  nbCredits!: number;

  /** Crédits encore à répartir entre les ECUE de l'UE. */
  @Column("numeric", { precision: 5, scale: 2, default: 0, transformer: transformerDecimal })
  creditsDisponibles!: number;

  @Column("text", { nullable: true })
  commentaire!: string | null;

  @Column("boolean", { default: true })
  actif!: boolean;

  @Index()
  @Column("text")
  filiereId!: string;

  @ManyToOne(() => FiliereEntity, { onDelete: "RESTRICT", nullable: false })
  @JoinColumn({ name: "filiereId" })
  filiere!: FiliereEntity;

  @Index()
  @Column("text")
  cycleId!: string;

  @ManyToOne(() => CycleEntity, { onDelete: "RESTRICT", nullable: false })
  @JoinColumn({ name: "cycleId" })
  cycle!: CycleEntity;

  @Index()
  @Column("text")
  niveauId!: string;

  @ManyToOne(() => NiveauEntity, { onDelete: "RESTRICT", nullable: false })
  @JoinColumn({ name: "niveauId" })
  niveau!: NiveauEntity;

  @Index()
  @Column("text")
  semestreId!: string;

  @ManyToOne(() => SemestreEntity, { onDelete: "RESTRICT", nullable: false })
  @JoinColumn({ name: "semestreId" })
  semestre!: SemestreEntity;

  @Index()
  @Column("text", { nullable: true })
  parcoursId!: string | null;

  @ManyToOne(() => ParcoursEntity, { onDelete: "SET NULL", nullable: true })
  @JoinColumn({ name: "parcoursId" })
  parcours!: ParcoursEntity | null;
}
