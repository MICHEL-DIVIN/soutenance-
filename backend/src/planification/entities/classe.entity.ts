import { Check, Column, Entity, Index, JoinColumn, ManyToOne, PrimaryColumn } from "typeorm";
import { DepartementEntity } from "./departement.entity.js";
import { NIVEAUX, type Niveau } from "./enums.js";

/** Nom unique dans tout l'établissement (l'import retrouve une classe par son seul nom). */
@Entity({ name: "classes" })
@Index("UQ_classes_nom", { synchronize: false })
@Check("CHK_classes_nom", `btrim("nom") <> ''`)
export class ClasseEntity {
  @PrimaryColumn("text")
  id!: string;

  @Column("text")
  nom!: string;

  @Column("text")
  filiere!: string;

  @Column({ type: "enum", enum: NIVEAUX, enumName: "niveau" })
  niveau!: Niveau;

  /** Code de la filière dans le matricule (« 24LC05 » : LC, « 25RT45 » : RT) - voir `dossier/matricule.ts`. */
  @Column("text", { nullable: true })
  codeMatricule!: string | null;

  @Index()
  @Column("text")
  departementId!: string;

  @ManyToOne(() => DepartementEntity, { onDelete: "RESTRICT", nullable: false })
  @JoinColumn({ name: "departementId" })
  departement!: DepartementEntity;
}
