import { Column, Entity, Index, JoinColumn, ManyToOne, PrimaryColumn } from "typeorm";
import { DepartementEntity } from "./departement.entity.js";
import { NIVEAUX, type Niveau } from "./enums.js";

@Entity({ name: "classes" })
export class ClasseEntity {
  @PrimaryColumn("text")
  id!: string;

  @Column("text")
  nom!: string;

  @Column("text")
  filiere!: string;

  @Column({ type: "enum", enum: NIVEAUX, enumName: "niveau" })
  niveau!: Niveau;

  @Index()
  @Column("text")
  departementId!: string;

  @ManyToOne(() => DepartementEntity, { onDelete: "RESTRICT", nullable: false })
  @JoinColumn({ name: "departementId" })
  departement!: DepartementEntity;
}
