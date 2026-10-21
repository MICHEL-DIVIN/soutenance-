import { Check, Column, Entity, Index, JoinColumn, ManyToOne, PrimaryColumn } from "typeorm";
import { AnneeAcademiqueEntity } from "./annee-academique.entity.js";
import { PARITES_SEMESTRE, TYPES_EVENEMENT_ACADEMIQUE, type PariteSemestre, type TypeEvenementAcademique } from "./enums.js";

/**
 * CU37 — une ligne du calendrier académique institutionnel (congés, sessions d'examens, conseils
 * pédagogiques, soutenances, concours d'entrée...), distincte d'un créneau d'emploi du temps : pas rattachée
 * à une classe précise, mais à une année académique et, le cas échéant, à une parité de semestres.
 */
@Entity({ name: "evenements_academiques" })
@Check("CHK_evenements_dates", `"dateFin" >= "dateDebut"`)
export class EvenementAcademiqueEntity {
  @PrimaryColumn("text")
  id!: string;

  @Index("IDX_evenements_academiques_anneeId")
  @Column("text")
  anneeId!: string;

  @ManyToOne(() => AnneeAcademiqueEntity, { onDelete: "CASCADE", nullable: false })
  @JoinColumn({ name: "anneeId", foreignKeyConstraintName: "FK_evenements_academiques_annee" })
  annee!: AnneeAcademiqueEntity;

  @Column({ type: "enum", enum: TYPES_EVENEMENT_ACADEMIQUE, enumName: "type_evenement_academique" })
  type!: TypeEvenementAcademique;

  @Column("text")
  libelle!: string;

  @Column("date")
  dateDebut!: string;

  @Column("date")
  dateFin!: string;

  /** `null` = concerne tout le monde (congé, conseil pédagogique, concours...) — voir `PariteSemestre`. */
  @Column({ type: "enum", enum: PARITES_SEMESTRE, enumName: "parite_semestre", nullable: true })
  semestresConcernes!: PariteSemestre | null;
}
