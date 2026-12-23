import { Check, Column, Entity, Index, JoinColumn, ManyToOne, PrimaryColumn } from "typeorm";
import { ParcoursEntity } from "./parcours.entity.js";
import { NiveauEntity } from "./niveau.entity.js";

/** Nom unique dans tout l'établissement (l'import retrouve une classe par son seul nom). Une classe suit un parcours
 * à un niveau que ce parcours couvre (contrôlé par `StructureService`). */
@Entity({ name: "classes" })
@Index("UQ_classes_nom", { synchronize: false })
@Check("CHK_classes_nom", `btrim("nom") <> ''`)
export class ClasseEntity {
  @PrimaryColumn("text")
  id!: string;

  @Column("text")
  nom!: string;

  /** Code de la filière dans le matricule (« 24LC05 » : LC, « 25RT45 » : RT) - voir `dossier/matricule.ts`. */
  @Column("text", { nullable: true })
  codeMatricule!: string | null;

  @Index()
  @Column("text")
  parcoursId!: string;

  @ManyToOne(() => ParcoursEntity, { onDelete: "RESTRICT", nullable: false })
  @JoinColumn({ name: "parcoursId" })
  parcours!: ParcoursEntity;

  @Index()
  @Column("text")
  niveauId!: string;

  @ManyToOne(() => NiveauEntity, { onDelete: "RESTRICT", nullable: false })
  @JoinColumn({ name: "niveauId" })
  niveau!: NiveauEntity;
}
