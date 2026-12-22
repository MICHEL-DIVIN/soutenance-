import { Check, Column, Entity, Index, JoinColumn, ManyToOne, PrimaryColumn } from "typeorm";
import { DepartementEntity } from "./departement.entity.js";
import { UniteEnseignementEntity } from "./unite-enseignement.entity.js";
import { EnseignantEntity } from "../../identity/entities/enseignant.entity.js";

/**
 * ECUE (élément constitutif d'une UE) : c'est lui qu'on planifie, qu'on enseigne et dont on suit l'avancement.
 * Il garde dans la base son nom technique d'origine, `ues`. Il appartient à une UE (RG3), est enseigné au cours
 * d'un seul semestre (RG4) et comprend des chapitres et sous-chapitres (RG5).
 */
@Entity({ name: "ues" })
@Index("UQ_ues_nom", { synchronize: false })
@Check("CHK_ues_nom", `btrim("nom") <> ''`)
@Check("CHK_ues_volume", `"volumeHoraire" > 0`)
@Check("CHK_ues_semestre_lmd", `"semestreLmd" IS NULL OR "semestreLmd" BETWEEN 1 AND 10`)
export class UeEntity {
  @PrimaryColumn("text")
  id!: string;

  @Column("text")
  nom!: string;

  @Index({ unique: true })
  @Column("text")
  code!: string;

  @Column("integer")
  volumeHoraire!: number;

  /** Semestre de la maquette LMD où l'UE est enseignée (S1…S6 licence, S7…S10 master), comme à l'école.
   * `null` : UE pas encore classée. Une UE de S5 ne se place que dans une classe de L3 au
   * 1er semestre du calendrier licence (voir `ueCompatibleAvecClasse`). */
  @Column("smallint", { nullable: true })
  semestreLmd!: number | null;

  @Index()
  @Column("text")
  departementId!: string;

  @ManyToOne(() => DepartementEntity, { onDelete: "RESTRICT", nullable: false })
  @JoinColumn({ name: "departementId" })
  departement!: DepartementEntity;

  /** UE qui regroupe cet ECUE (RG3). `null` : ECUE créé avant l'ajout des UE, pas encore rangé. */
  @Index()
  @Column("text", { nullable: true })
  uniteId!: string | null;

  /** Une UE qui a encore des ECUE ne se supprime pas. */
  @ManyToOne(() => UniteEnseignementEntity, { onDelete: "RESTRICT", nullable: true })
  @JoinColumn({ name: "uniteId" })
  unite!: UniteEnseignementEntity | null;

  @Column("text", { nullable: true })
  titulaireId!: string | null;

  /** Perd son titulaire (mais n'est pas bloquée) si le compte enseignant est supprimé. */
  @ManyToOne(() => EnseignantEntity, { onDelete: "SET NULL", nullable: true })
  @JoinColumn({ name: "titulaireId" })
  titulaire!: EnseignantEntity | null;
}
