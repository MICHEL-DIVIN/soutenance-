import { Check, Column, Entity, Index, JoinColumn, ManyToOne, PrimaryColumn } from "typeorm";
import { EmploiDuTempsEntity } from "./emploi-du-temps.entity.js";
import { SalleEntity } from "./salle.entity.js";
import { EnseignantEntity } from "../../identity/entities/enseignant.entity.js";
import { STATUT_SEANCE, type StatutSeance } from "./enums.js";

/** Occurrence concrète d'un créneau, une par semaine (CU11/CU12/CU13/CU23/CU28) — matérialisée par
 * `genererSeances` à la publication du semestre. Une seule séance par (créneau, date) — l'index unique est le
 * filet de sécurité qui empêche un report d'atterrir sur une date déjà occupée par ce même créneau. */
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

  /** Secret HMAC de la séance (CU18 hors ligne) — généré au démarrage, jamais réutilisé pour une autre
   * séance. Permet au QR d'être généré/validé sans round-trip serveur, voir `pointage/qr-code.ts`. */
  @Column("text", { nullable: true })
  secretSeance!: string | null;

  /** Enseignant remplaçant (CU13) — le titulaire vient de `emploiDuTemps.enseignant` si absent. */
  @Column("text", { nullable: true })
  remplacantId!: string | null;
  @ManyToOne(() => EnseignantEntity, { onDelete: "SET NULL", nullable: true })
  @JoinColumn({ name: "remplacantId" })
  remplacant!: EnseignantEntity | null;

  /** Salle exceptionnelle (CU12) — celle du créneau si absente. */
  @Column("text", { nullable: true })
  salleId!: string | null;
  @ManyToOne(() => SalleEntity, { onDelete: "SET NULL", nullable: true })
  @JoinColumn({ name: "salleId" })
  salle!: SalleEntity | null;

  /** Auto-référence : un report ne mute JAMAIS la séance d'origine (marquée `reportee`), il en crée une
   * nouvelle qui pointe ici — trace d'audit complète, jamais de perte d'historique. */
  @Column("text", { nullable: true })
  reportDeId!: string | null;
  @ManyToOne(() => SeanceEntity, { onDelete: "SET NULL", nullable: true })
  @JoinColumn({ name: "reportDeId" })
  reportDe!: SeanceEntity | null;
}
