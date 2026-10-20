import { Column, Entity, Index, JoinColumn, ManyToOne, PrimaryColumn } from "typeorm";
import { EtudiantEntity } from "../../identity/entities/etudiant.entity.js";
import { ClasseEntity } from "../../planification/entities/classe.entity.js";
import { AnneeAcademiqueEntity } from "../../planification/entities/annee-academique.entity.js";
import { STATUT_INSCRIPTION, type StatutInscription } from "./enums.js";

/**
 * Porte `Inscription` de `lib/domain.ts` (CU9) — l'association étudiant↔classe↔année dont le mémoire cite
 * explicitement le caractère « ternaire » comme raison du choix de Postgres. Entité posée ici en amont,
 * strictement pour les besoins de lecture du module Pointage (CU17/19/28 : qui est inscrit dans la classe
 * d'une séance) ; le CRUD complet (inscription, réinscription, changement de statut) reste à construire dans
 * une passe « Dossier » dédiée.
 */
@Entity({ name: "inscriptions" })
/** Une seule inscription par étudiant et par année : un changement de classe modifie l'inscription existante. */
@Index(["etudiantId", "anneeId"], { unique: true })
export class InscriptionEntity {
  @PrimaryColumn("text")
  id!: string;

  @Index()
  @Column("text")
  etudiantId!: string;
  @ManyToOne(() => EtudiantEntity, { onDelete: "RESTRICT", nullable: false })
  @JoinColumn({ name: "etudiantId" })
  etudiant!: EtudiantEntity;

  @Index()
  @Column("text")
  classeId!: string;
  @ManyToOne(() => ClasseEntity, { onDelete: "RESTRICT", nullable: false })
  @JoinColumn({ name: "classeId" })
  classe!: ClasseEntity;

  @Index()
  @Column("text")
  anneeId!: string;
  @ManyToOne(() => AnneeAcademiqueEntity, { onDelete: "RESTRICT", nullable: false })
  @JoinColumn({ name: "anneeId" })
  annee!: AnneeAcademiqueEntity;

  @Column("date")
  dateInscription!: string;

  @Column({ type: "enum", enum: STATUT_INSCRIPTION, enumName: "statut_inscription", default: "actif" })
  statut!: StatutInscription;
}
