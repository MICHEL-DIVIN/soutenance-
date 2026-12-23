import { Check, Column, Entity, Index, JoinColumn, ManyToOne, PrimaryColumn, type Relation } from "typeorm";
import { UniteEnseignementEntity } from "./unite-enseignement.entity.js";
import { EnseignantEntity } from "../../identity/entities/enseignant.entity.js";
import { transformerDecimal } from "./decimal.js";

/**
 * ECUE (table `ecue` du modèle) : c'est lui qu'on planifie, qu'on enseigne et dont on suit l'avancement. Il garde
 * dans la base son nom technique d'origine, `ues`. Il appartient toujours à une UE et se déroule dans le semestre de
 * cette UE ; code unique dans son UE. `volumeHoraire` est le `nb_heures` du modèle.
 */
@Entity({ name: "ues" })
@Index("UQ_ues_unite_code", ["uniteId", "code"], { unique: true })
@Check("CHK_ues_nom", `btrim("nom") <> ''`)
@Check("CHK_ues_volume", `"volumeHoraire" > 0`)
@Check("CHK_ues_coef", `"coef" > 0`)
@Check("CHK_ues_note_plancher", `"notePlancher" IS NULL OR "notePlancher" BETWEEN 0 AND 20`)
export class UeEntity {
  @PrimaryColumn("text")
  id!: string;

  @Column("text")
  code!: string;

  /** `libelle` du modèle. */
  @Column("text")
  nom!: string;

  /** `nb_heures` du modèle. */
  @Column("integer")
  volumeHoraire!: number;

  @Column("numeric", { precision: 5, scale: 2, default: 0, transformer: transformerDecimal })
  nbCredits!: number;

  @Column("text", { nullable: true })
  commentaire!: string | null;

  @Column("boolean", { default: true })
  actif!: boolean;

  @Column("integer", { default: 1 })
  coef!: number;

  @Column("numeric", { precision: 4, scale: 2, nullable: true, transformer: transformerDecimal })
  notePlancher!: number | null;

  /** UE qui regroupe cet ECUE ; une UE qui a encore des ECUE ne se supprime pas. */
  @Index()
  @Column("text")
  uniteId!: string;

  @ManyToOne(() => UniteEnseignementEntity, { onDelete: "RESTRICT", nullable: false })
  @JoinColumn({ name: "uniteId" })
  unite!: Relation<UniteEnseignementEntity>;

  /** Ajout d'eduKa : enseignant titulaire. Perd son titulaire (sans être bloqué) si le compte est supprimé. */
  @Column("text", { nullable: true })
  titulaireId!: string | null;

  @ManyToOne(() => EnseignantEntity, { onDelete: "SET NULL", nullable: true })
  @JoinColumn({ name: "titulaireId" })
  titulaire!: EnseignantEntity | null;
}
