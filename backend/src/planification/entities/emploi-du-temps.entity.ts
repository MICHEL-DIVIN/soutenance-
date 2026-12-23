import { Check, Column, Entity, Index, JoinColumn, ManyToOne, PrimaryColumn } from "typeorm";
import { UeEntity } from "./ue.entity.js";
import { ClasseAnneeEntity } from "./classe-annee.entity.js";
import { EnseignantEntity } from "../../identity/entities/enseignant.entity.js";
import { JOURS, STATUT_EMPLOI_DU_TEMPS, type Jour, type StatutEmploiDuTemps } from "./enums.js";

/** Créneau hebdomadaire récurrent (table `emploi_du_temps` du modèle) - le « gabarit » à partir duquel `Seance`
 * matérialise une occurrence par semaine une fois le semestre publié (voir `PublicationService`). Il désigne un ECUE
 * (`ueId`, `ecue_id` du modèle), un enseignant et une classe d'une année (`classeAnneeId`) : son semestre est celui de
 * l'UE de l'ECUE, daté pour l'année de la classe dans `semestres_annees`, et sa salle celle de la classe pour l'année. */
@Entity({ name: "emplois_du_temps" })
@Index(["jour"])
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

  /** Classe d'une année (`classe_annee_id` du modèle) : elle donne l'année du créneau et sa salle. */
  @Index()
  @Column("text")
  classeAnneeId!: string;
  @ManyToOne(() => ClasseAnneeEntity, { onDelete: "RESTRICT", nullable: false })
  @JoinColumn({ name: "classeAnneeId" })
  classeAnnee!: ClasseAnneeEntity;

  /** Bornes facultatives dans le semestre : posées quand un enseignant en remplace un autre (voir
   * `AffectationsService.transferer`). Sans elles, le créneau couvre tout le semestre. */
  @Column("date", { nullable: true })
  valableDu!: string | null;

  @Column("date", { nullable: true })
  valableAu!: string | null;
}
