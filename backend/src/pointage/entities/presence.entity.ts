import { Column, Entity, Index, JoinColumn, ManyToOne, OneToMany, PrimaryColumn } from "typeorm";
import { transformerChiffre } from "../../common/util/transformer-chiffre.js";
import { SeanceEntity } from "../../planification/entities/seance.entity.js";
import { EtudiantEntity } from "../../identity/entities/etudiant.entity.js";
import { PieceJustificatifEntity } from "./piece-justificatif.entity.js";
import { STATUT_PRESENCE, MODE_VALIDATION, STATUT_JUSTIFICATIF, type StatutPresence, type ModeValidation, type StatutJustificatif } from "./enums.js";

/** Porte `Presence` de `lib/domain.ts` (CU10, CU11, CU13, CU15, CU16, CU18). Une ligne par (séance, étudiant). */
@Entity({ name: "presences" })
@Index(["seanceId", "etudiantId"], { unique: true })
export class PresenceEntity {
  @PrimaryColumn("text")
  id!: string;

  @Index()
  @Column("text")
  seanceId!: string;
  @ManyToOne(() => SeanceEntity, { onDelete: "RESTRICT", nullable: false })
  @JoinColumn({ name: "seanceId" })
  seance!: SeanceEntity;

  @Index()
  @Column("text")
  etudiantId!: string;
  @ManyToOne(() => EtudiantEntity, { onDelete: "RESTRICT", nullable: false })
  @JoinColumn({ name: "etudiantId" })
  etudiant!: EtudiantEntity;

  @Column({ type: "enum", enum: STATUT_PRESENCE, enumName: "statut_presence" })
  statut!: StatutPresence;

  @Column("timestamptz")
  heureValidation!: Date;

  @Column({ type: "enum", enum: MODE_VALIDATION, enumName: "mode_validation" })
  modeValidation!: ModeValidation;

  /** Coché par l'enseignant lors d'une saisie de secours (CU11) : l'étudiant n'a pas de téléphone pour scanner. */
  @Column("boolean", { default: false })
  sansTelephone!: boolean;

  /** CU13, CU19 : `true` dès que cette absence a été couverte par un SMS aux parents - soit tout de suite (1ʳᵉ
   * absence de l'étudiant ce jour-là), soit dans le récapitulatif envoyé à la dernière séance non close de sa
   * classe ce même jour (voir `PointageService.notifierAbsenceParent`) - jamais un SMS par séance manquée. */
  @Column("boolean", { default: false })
  parentNotifie!: boolean;

  @Column("text", { nullable: true, transformer: transformerChiffre })
  motifJustificatif!: string | null;

  /** Pièces du justificatif (photos, PDF), dans l'ordre de dépôt - vide tant qu'aucun justificatif n'est déposé. */
  @OneToMany(() => PieceJustificatifEntity, (p) => p.presence)
  pieces!: PieceJustificatifEntity[];

  @Column("timestamptz", { nullable: true })
  dateValidationJustificatif!: Date | null;

  /** Motif du refus écrit par la Scolarité, montré à l'étudiant ; chiffré comme le motif de l'absence (il peut
   * évoquer la santé). Effacé à la validation et quand l'étudiant dépose un nouveau justificatif. */
  @Column("text", { nullable: true, transformer: transformerChiffre })
  motifRefusJustificatif!: string | null;

  @Column({ type: "enum", enum: STATUT_JUSTIFICATIF, enumName: "statut_justificatif", nullable: true })
  statutValidationJustificatif!: StatutJustificatif | null;

  /** RG24 : nombre de justificatifs déposés pour cette absence (au plus `NB_MAX_DEPOTS_JUSTIFICATIF`). */
  @Column("int", { default: 0 })
  nbDepotsJustificatif!: number;

  // --- Traçabilité du scan (CU9, CU10 hors ligne) - absents pour une saisie manuelle. `horodatageScanClient`
  // est l'horodatage capturé côté téléphone au moment du scan (distinct de `heureValidation`, l'horodatage
  // serveur) : leur écart est une donnée d'audit exploitable, notamment pour un scan différé.

  @Column("text", { nullable: true })
  identifiantAppareilPointage!: string | null;

  @Column("double precision", { nullable: true })
  latPointage!: number | null;

  @Column("double precision", { nullable: true })
  lngPointage!: number | null;

  @Column("double precision", { nullable: true })
  precisionPointage!: number | null;

  @Column("timestamptz", { nullable: true })
  horodatageScanClient!: Date | null;
}
