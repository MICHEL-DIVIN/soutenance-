import { Check, Column, Entity, Index, JoinColumn, ManyToOne, PrimaryColumn } from "typeorm";
import { DepartementEntity } from "./departement.entity.js";
import { EnseignantEntity } from "../../identity/entities/enseignant.entity.js";

@Entity({ name: "ues" })
@Index("UQ_ues_nom", { synchronize: false })
@Check("CHK_ues_nom", `btrim("nom") <> ''`)
@Check("CHK_ues_volume", `"volumeHoraire" > 0`)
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

  @Index()
  @Column("text")
  departementId!: string;

  @ManyToOne(() => DepartementEntity, { onDelete: "RESTRICT", nullable: false })
  @JoinColumn({ name: "departementId" })
  departement!: DepartementEntity;

  @Column("text", { nullable: true })
  titulaireId!: string | null;

  /** Perd son titulaire (mais n'est pas bloquée) si le compte enseignant est supprimé. */
  @ManyToOne(() => EnseignantEntity, { onDelete: "SET NULL", nullable: true })
  @JoinColumn({ name: "titulaireId" })
  titulaire!: EnseignantEntity | null;
}
