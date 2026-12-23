import { Check, Column, Entity, Index, JoinColumn, ManyToOne, PrimaryColumn } from "typeorm";
import { FiliereEntity } from "./filiere.entity.js";
import { CycleEntity } from "./cycle.entity.js";
import { NiveauEntity } from "./niveau.entity.js";
import { ParcoursEntity } from "./parcours.entity.js";

/**
 * Classe du catalogue (table `classe` du modèle) : nom unique dans tout l'établissement (l'import retrouve une classe
 * par son seul nom). Filière, cycle, niveau et parcours sont facultatifs ; leurs libellés sont recopiés à
 * l'enregistrement (`libelleFiliere`…), pour garder le nom lisible même si l'élément change ensuite. La classe est
 * ouverte pour une année par `classes_annees` (salle, effectif) : c'est à elle que se rattachent inscriptions,
 * créneaux et bureau.
 */
@Entity({ name: "classes" })
@Index("UQ_classes_nom", { synchronize: false })
@Check("CHK_classes_nom", `btrim("nom") <> ''`)
@Check("CHK_classes_code_matricule", `"codeMatricule" IS NULL OR "codeMatricule" ~ '^[A-Z]{2}$'`)
export class ClasseEntity {
  @PrimaryColumn("text")
  id!: string;

  /** `libelle` du modèle. */
  @Column("text")
  nom!: string;

  @Column("text", { nullable: true })
  commentaire!: string | null;

  @Column("boolean", { default: true })
  actif!: boolean;

  @Column("text", { nullable: true })
  libelleNiveau!: string | null;

  @Column("text", { nullable: true })
  libelleFiliere!: string | null;

  @Column("text", { nullable: true })
  libelleCycle!: string | null;

  @Column("text", { nullable: true })
  libelleParcours!: string | null;

  @Index()
  @Column("text", { nullable: true })
  filiereId!: string | null;

  @ManyToOne(() => FiliereEntity, { onDelete: "SET NULL", nullable: true })
  @JoinColumn({ name: "filiereId" })
  filiere!: FiliereEntity | null;

  @Index()
  @Column("text", { nullable: true })
  cycleId!: string | null;

  @ManyToOne(() => CycleEntity, { onDelete: "SET NULL", nullable: true })
  @JoinColumn({ name: "cycleId" })
  cycle!: CycleEntity | null;

  @Index()
  @Column("text", { nullable: true })
  niveauId!: string | null;

  @ManyToOne(() => NiveauEntity, { onDelete: "SET NULL", nullable: true })
  @JoinColumn({ name: "niveauId" })
  niveau!: NiveauEntity | null;

  @Index()
  @Column("text", { nullable: true })
  parcoursId!: string | null;

  @ManyToOne(() => ParcoursEntity, { onDelete: "SET NULL", nullable: true })
  @JoinColumn({ name: "parcoursId" })
  parcours!: ParcoursEntity | null;

  /** Ajout d'eduKa : code de la filière dans le matricule (« LIC-INFO1A-AP-01-26 » : AP) - voir `dossier/matricule.ts`. */
  @Column("text", { nullable: true })
  codeMatricule!: string | null;
}
