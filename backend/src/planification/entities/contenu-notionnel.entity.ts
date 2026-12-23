import { Check, Column, Entity, Index, JoinColumn, ManyToOne, PrimaryColumn } from "typeorm";
import { UeEntity } from "./ue.entity.js";

/**
 * Contenu notionnel d'un ECUE (table `contenus_notionnels`) : une notion du programme, avec son objectif
 * pédagogique et sa place dans le programme. Pas de sous-contenus. Deux contenus d'un même ECUE ne portent jamais
 * le même titre (UNIQUE(ecueId, titre)) : c'est par son titre, recopié en ligne « • titre » dans le contenu traité
 * d'une fiche de cours, qu'un contenu est reconnu comme traité (voir `suivi/contenus.ts`).
 */
@Entity({ name: "contenus_notionnels" })
@Index("UQ_contenus_notionnels_titre", ["ecueId", "titre"], { unique: true })
@Check("CHK_contenus_notionnels_titre", `btrim("titre") <> ''`)
export class ContenuNotionnelEntity {
  @PrimaryColumn("text")
  id!: string;

  @Index()
  @Column("text")
  ecueId!: string;

  /** Supprimer un ECUE supprime son programme. */
  @ManyToOne(() => UeEntity, { onDelete: "CASCADE", nullable: false })
  @JoinColumn({ name: "ecueId" })
  ecue!: UeEntity;

  @Column("text")
  titre!: string;

  @Column("text")
  objectifPedagogique!: string;

  @Column("integer")
  ordre!: number;
}
