import { Check, Column, Entity, Index, JoinColumn, ManyToOne, PrimaryColumn } from "typeorm";
import { EmploiDuTempsEntity } from "./emploi-du-temps.entity.js";
import { STATUT_SEANCE, type StatutSeance } from "./enums.js";

/** Occurrence concrète d'un créneau, une par semaine (CU8, CU13) - matérialisée à la publication du semestre
 * d'une année (`PublicationService.publier`). Une seule séance par (créneau, date). Une séance ne se
 * reporte pas : elle a lieu ou est annulée. Elle se tient dans la salle de la classe, avec l'enseignant du créneau. */
@Entity({ name: "seances" })
@Index(["emploiDuTempsId", "date"], { unique: true })
@Check("CHK_seances_heures", `"heureFin" > "heureDebut"`)
export class SeanceEntity {
  @PrimaryColumn("text")
  id!: string;

  @Index()
  @Column("text")
  emploiDuTempsId!: string;
  @ManyToOne(() => EmploiDuTempsEntity, { onDelete: "RESTRICT", nullable: false })
  @JoinColumn({ name: "emploiDuTempsId" })
  emploiDuTemps!: EmploiDuTempsEntity;

  @Column("date")
  date!: string;

  @Column("text")
  heureDebut!: string;

  @Column("text")
  heureFin!: string;

  @Column({ type: "enum", enum: STATUT_SEANCE, enumName: "statut_seance", default: "prevue" })
  statut!: StatutSeance;

  @Column("timestamptz", { nullable: true })
  horodatageDemarrage!: Date | null;

  @Column("timestamptz", { nullable: true })
  horodatageCloture!: Date | null;

  /** Secret HMAC de la séance (CU9 hors ligne) - généré au démarrage, jamais réutilisé pour une autre
   * séance. Permet au QR d'être généré/validé sans round-trip serveur, voir `pointage/qr-code.ts`. */
  @Column("text", { nullable: true })
  secretSeance!: string | null;
}
