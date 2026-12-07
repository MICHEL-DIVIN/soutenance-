import { Check, Column, Entity, Index, JoinColumn, ManyToOne, PrimaryColumn } from "typeorm";
import { UeEntity } from "./ue.entity.js";
import { ClasseEntity } from "./classe.entity.js";
import { SalleEntity } from "./salle.entity.js";
import { SemestreEntity } from "./semestre.entity.js";
import { EnseignantEntity } from "../../identity/entities/enseignant.entity.js";
import { JOURS, STATUT_EMPLOI_DU_TEMPS, type Jour, type StatutEmploiDuTemps } from "./enums.js";

/** Créneau hebdomadaire récurrent (CU11) - le « gabarit » à partir duquel `Seance` matérialise une occurrence
 * par semaine une fois le semestre publié (voir `genererSeances`). */
@Entity({ name: "emplois_du_temps" })
@Index(["semestreId", "jour"])
@Check("CHK_creneaux_heures", `"heureFin" > "heureDebut"`)
@Check("CHK_creneaux_validite", `"valableDu" IS NULL OR "valableAu" IS NULL OR "valableAu" >= "valableDu"`)
export class EmploiDuTempsEntity {
  @PrimaryColumn("text")
  id!: string;

  @Column({ type: "enum", enum: JOURS, enumName: "jour" })
  jour!: Jour;

  @Column("text")
  heureDebut!: string;

  @Column("text")
  heureFin!: string;

  @Column({ type: "enum", enum: STATUT_EMPLOI_DU_TEMPS, enumName: "statut_emploi_du_temps", default: "brouillon" })
  statut!: StatutEmploiDuTemps;

  @Index()
  @Column("text")
  ueId!: string;
  @ManyToOne(() => UeEntity, { onDelete: "RESTRICT", nullable: false })
  @JoinColumn({ name: "ueId" })
  ue!: UeEntity;

  @Index()
  @Column("text")
  enseignantId!: string;
  @ManyToOne(() => EnseignantEntity, { onDelete: "RESTRICT", nullable: false })
  @JoinColumn({ name: "enseignantId" })
  enseignant!: EnseignantEntity;

  @Index()
  @Column("text")
  classeId!: string;
  @ManyToOne(() => ClasseEntity, { onDelete: "RESTRICT", nullable: false })
  @JoinColumn({ name: "classeId" })
  classe!: ClasseEntity;

  @Index()
  @Column("text")
  salleId!: string;
  @ManyToOne(() => SalleEntity, { onDelete: "RESTRICT", nullable: false })
  @JoinColumn({ name: "salleId" })
  salle!: SalleEntity;

  @Index()
  @Column("text")
  semestreId!: string;
  @ManyToOne(() => SemestreEntity, { onDelete: "CASCADE", nullable: false })
  @JoinColumn({ name: "semestreId" })
  semestre!: SemestreEntity;

  /** Bornes facultatives dans le semestre : posées quand un enseignant en remplace un autre (voir
   * `AffectationsService.transferer`). Sans elles, le créneau couvre tout le semestre. */
  @Column("date", { nullable: true })
  valableDu!: string | null;

  @Column("date", { nullable: true })
  valableAu!: string | null;
}
