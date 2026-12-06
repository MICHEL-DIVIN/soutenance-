import { Check, Column, Entity, Index, JoinColumn, ManyToOne, PrimaryColumn } from "typeorm";
import { AnneeAcademiqueEntity } from "./annee-academique.entity.js";
import { CYCLES, type Cycle } from "./enums.js";

/**
 * CIRAS : toutes les licences (L1/L2/L3) démarrent au même moment, les masters ont leur propre rentrée -
 * deux calendriers de semestre distincts par année (`cycle`), chacun avec ses propres dates. `EmploiDuTemps`
 * pointe vers le semestre du bon cycle pour sa classe (voir `cycleDuNiveau` dans `enums.ts`).
 *
 * Dans un même (année, cycle) : un seul semestre d'ordre 1 et un d'ordre 2, libellé unique (index créés par les
 * migrations CycleSemestreLicenceMaster et SemestresParCycle) ; inclusion dans l'année et non-chevauchement
 * contrôlés par le service.
 */
@Entity({ name: "semestres" })
@Index("IDX_semestres_annee_cycle_ordre", ["anneeId", "cycle", "ordre"], { unique: true })
@Index("UQ_semestres_libelle", { synchronize: false })
@Check("CHK_semestres_dates", `"dateFin" >= "dateDebut"`)
export class SemestreEntity {
  @PrimaryColumn("text")
  id!: string;

  @Index()
  @Column("text")
  anneeId!: string;

  @ManyToOne(() => AnneeAcademiqueEntity, { onDelete: "CASCADE", nullable: false })
  @JoinColumn({ name: "anneeId" })
  annee!: AnneeAcademiqueEntity;

  @Column("text")
  libelle!: string;

  @Column({ type: "enum", enum: CYCLES, enumName: "cycle" })
  cycle!: Cycle;

  /** Position du semestre DANS SON CYCLE (1er ou 2e semestre du calendrier licence, ou du calendrier master)
   * - distinct de son numéro LMD (`numeroSemestreLmd` côté web, calculé à partir de `ordre` + niveau de la
   * classe : S1/S2 pour L1, S7/S8 pour M1...). Un (année, cycle) a toujours exactement un semestre d'`ordre`
   * 1 et un d'`ordre` 2, voir la contrainte d'unicité posée par `StructureService.creerSemestre`. */
  @Column("smallint")
  ordre!: 1 | 2;

  @Column("date")
  dateDebut!: string;

  @Column("date")
  dateFin!: string;
}
