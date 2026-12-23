import { Check, Column, Entity, Index, JoinColumn, ManyToOne, PrimaryColumn } from "typeorm";
import { ParcoursEntity } from "./parcours.entity.js";
import { AnneeAcademiqueEntity } from "./annee-academique.entity.js";
import { SemestreEntity } from "./semestre.entity.js";

/**
 * Unité d'enseignement (UE) d'un parcours pour une année académique : elle regroupe un ou plusieurs ECUE (table
 * technique `ues`, `UeEntity`). RG3 : une UE est rattachée à un seul semestre ; un ECUE se déroule dans le semestre
 * de son UE. Code et nom uniques dans une même année ; le semestre est l'un des niveaux couverts par le parcours.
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

  @Index()
  @Column("text")
  semestreId!: string;

  @ManyToOne(() => SemestreEntity, { onDelete: "RESTRICT", nullable: false })
  @JoinColumn({ name: "semestreId" })
  semestre!: SemestreEntity;
}
