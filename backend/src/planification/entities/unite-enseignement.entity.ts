import { Check, Column, Entity, Index, JoinColumn, ManyToOne, OneToMany, PrimaryColumn, type Relation } from "typeorm";
import { ParcoursEntity } from "./parcours.entity.js";
import { AnneeAcademiqueEntity } from "./annee-academique.entity.js";
import { UniteEnseignementSemestreEntity } from "./unite-enseignement-semestre.entity.js";

/**
 * Unité d'enseignement (UE) d'un parcours pour une année académique : elle regroupe un ou plusieurs ECUE (table
 * technique `ues`, `UeEntity`). Elle se déroule au cours d'un ou de plusieurs semestres de son parcours (association
 * `unites_enseignement_semestres`) ; un ECUE se déroule dans les semestres de son UE. Code et nom uniques dans une
 * même année.
 */
@Entity({ name: "unites_enseignement" })
@Index("UQ_unites_enseignement_code_annee", ["code", "anneeId"], { unique: true })
@Index("UQ_unites_enseignement_nom_annee", ["nom", "anneeId"], { unique: true })
@Check("CHK_unites_enseignement_nom", `btrim("nom") <> ''`)
export class UniteEnseignementEntity {
  @PrimaryColumn("text")
  id!: string;

  @Column("text")
  nom!: string;

  @Column("text")
  code!: string;

  @Index()
  @Column("text")
  parcoursId!: string;

  @ManyToOne(() => ParcoursEntity, { onDelete: "RESTRICT", nullable: false })
  @JoinColumn({ name: "parcoursId" })
  parcours!: ParcoursEntity;

  @Index()
  @Column("text")
  anneeId!: string;

  @ManyToOne(() => AnneeAcademiqueEntity, { onDelete: "RESTRICT", nullable: false })
  @JoinColumn({ name: "anneeId" })
  annee!: AnneeAcademiqueEntity;

  @OneToMany(() => UniteEnseignementSemestreEntity, (us) => us.unite)
  semestres?: Relation<UniteEnseignementSemestreEntity>[];
}
