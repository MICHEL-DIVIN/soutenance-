import { Check, Column, Entity, Index, JoinColumn, ManyToOne, PrimaryColumn } from "typeorm";
import { CycleEntity } from "./cycle.entity.js";

/** Filière d'un cycle (Informatique, Réseaux et télécoms…). Nom et code uniques dans tout l'établissement ; un cycle
 * qui a encore des filières ne se supprime pas. */
@Entity({ name: "filieres" })
@Index("UQ_filieres_nom", ["nom"], { unique: true })
@Index("UQ_filieres_code", ["code"], { unique: true })
@Check("CHK_filieres_nom", `btrim("nom") <> ''`)
export class FiliereEntity {
  @PrimaryColumn("text")
  id!: string;

  @Column("text")
  nom!: string;

  @Column("text")
  code!: string;

  @Index()
  @Column("text")
  cycleId!: string;

  @ManyToOne(() => CycleEntity, { onDelete: "RESTRICT", nullable: false })
  @JoinColumn({ name: "cycleId" })
  cycle!: CycleEntity;
}
