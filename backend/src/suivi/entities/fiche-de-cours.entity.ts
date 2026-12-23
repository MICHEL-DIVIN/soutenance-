import { Column, Entity, Index, JoinColumn, ManyToOne, PrimaryColumn } from "typeorm";
import { transformerChiffre } from "../../common/util/transformer-chiffre.js";
import { SeanceEntity } from "../../planification/entities/seance.entity.js";
import { BureauDeClasseEntity } from "../../dossier/entities/bureau-de-classe.entity.js";
import { STATUT_SIGNATURE, type StatutSignature } from "./enums.js";
import type { SignatureManuscrite } from "../signature.js";

/**
 * Porte `FicheDeCours` (CU2, CU3, CU6, CU21, CU23). Une fiche par séance, rédigée par un membre du bureau de classe
 * (son mandat : `redacteurId` → bureaux_de_classe) et signée par l'enseignant qui a fait la séance : le remplaçant
 * s'il y en a un, sinon l'enseignant du créneau (voir `enseignantSignataire` dans `suivi/contenus.ts` ; rien n'est
 * stocké). Les contenus notionnels traités sont les lignes « • titre » de `contenuTraite`.
 * Une seule fiche par séance, garantie par la base même entre deux soumissions simultanées.
 */
@Entity({ name: "fiches_de_cours" })
@Index("UQ_fiches_seance", ["seanceId"], { unique: true })
export class FicheDeCoursEntity {
  @PrimaryColumn("text")
  id!: string;

  @Column("text")
  seanceId!: string;
  @ManyToOne(() => SeanceEntity, { onDelete: "RESTRICT", nullable: false })
  @JoinColumn({ name: "seanceId" })
  seance!: SeanceEntity;

  /** Mandat (délégué ou sous-délégué) au titre duquel la fiche a été rédigée. */
  @Index()
  @Column("text")
  redacteurId!: string;
  @ManyToOne(() => BureauDeClasseEntity, { onDelete: "RESTRICT", nullable: false })
  @JoinColumn({ name: "redacteurId" })
  redacteur!: BureauDeClasseEntity;

  /** Lignes « • titre » des contenus notionnels cochés, puis le texte libre du délégué. */
  @Column("text")
  contenuTraite!: string;

  @Column("timestamptz")
  dateSaisie!: Date;

  @Column("text")
  remarques!: string;

  @Column("timestamptz", { nullable: true })
  dateSignature!: Date | null;

  @Column({ type: "enum", enum: STATUT_SIGNATURE, enumName: "statut_signature", default: "en_attente" })
  statutSignature!: StatutSignature;

  @Column("text", { nullable: true, transformer: transformerChiffre })
  motifContestation!: string | null;

  /** RG27 : nombre de soumissions par le bureau de classe (au plus `NB_MAX_SOUMISSIONS_FICHE`). */
  @Column("int", { default: 0 })
  nbSoumissions!: number;

  /** Tracé manuscrit (CU3) et empreinte qui le lie au contenu signé - absents avant la signature. */
  @Column("jsonb", { nullable: true })
  signature!: SignatureManuscrite | null;

  @Column("text", { nullable: true })
  empreinteSignature!: string | null;
}
