import { Check, Column, Entity, Index, JoinColumn, ManyToOne, PrimaryColumn } from "typeorm";
import { UniteEnseignementEntity } from "./unite-enseignement.entity.js";
import { EnseignantEntity } from "../../identity/entities/enseignant.entity.js";

/**
 * ECUE (élément constitutif d'une UE) : c'est lui qu'on planifie, qu'on enseigne et dont on suit l'avancement.
 * Il garde dans la base son nom technique d'origine, `ues`. Il appartient toujours à une UE et se déroule dans le
 * semestre de cette UE (RG3) ; code et nom uniques dans son UE.
 */
@Entity({ name: "ues" })
@Index("UQ_ues_unite_code", ["uniteId", "code"], { unique: true })
@Index("UQ_ues_unite_nom", ["uniteId", "nom"], { unique: true })
@Check("CHK_ues_nom", `btrim("nom") <> ''`)
@Check("CHK_ues_volume", `"volumeHoraire" > 0`)
export class UeEntity {
  @PrimaryColumn("text")
  id!: string;

  @Column("text")
  nom!: string;

  @Column("text")
  code!: string;

  @Column("integer")
  volumeHoraire!: number;

  /** UE qui regroupe cet ECUE (RG3) ; une UE qui a encore des ECUE ne se supprime pas. */
  @Index()
  @Column("text")
  uniteId!: string;

  @ManyToOne(() => UniteEnseignementEntity, { onDelete: "RESTRICT", nullable: false })
  @JoinColumn({ name: "uniteId" })
  unite!: UniteEnseignementEntity;

  @Column("text", { nullable: true })
  titulaireId!: string | null;

  /** Perd son titulaire (mais n'est pas bloqué) si le compte enseignant est supprimé. */
  @ManyToOne(() => EnseignantEntity, { onDelete: "SET NULL", nullable: true })
  @JoinColumn({ name: "titulaireId" })
  titulaire!: EnseignantEntity | null;
}
