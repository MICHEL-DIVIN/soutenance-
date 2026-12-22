import { Column, Entity, Index, JoinColumn, JoinTable, ManyToMany, ManyToOne, PrimaryColumn } from "typeorm";
import { transformerChiffre } from "../../common/util/transformer-chiffre.js";
import { SeanceEntity } from "../../planification/entities/seance.entity.js";
import { EtudiantEntity } from "../../identity/entities/etudiant.entity.js";
import { EnseignantEntity } from "../../identity/entities/enseignant.entity.js";
import { ChapitreEntity } from "../../planification/entities/chapitre.entity.js";
import { STATUT_SIGNATURE, type StatutSignature } from "./enums.js";
import type { SignatureManuscrite } from "../signature.js";

/** Porte `FicheDeCours` de `lib/domain.ts` (CU2, CU3, CU6, CU21, CU23). Une fiche par séance (rédigée par le délégué,
 * signée par l'enseignant). */
/** Une seule fiche par séance, garantie par la base même entre deux soumissions simultanées. */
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

  @Column("text")
  redacteurId!: string;
  @ManyToOne(() => EtudiantEntity, { onDelete: "RESTRICT", nullable: false })
  @JoinColumn({ name: "redacteurId" })
  redacteur!: EtudiantEntity;

  @Column("text")
  signataireId!: string;
  @ManyToOne(() => EnseignantEntity, { onDelete: "RESTRICT", nullable: false })
  @JoinColumn({ name: "signataireId" })
  signataire!: EnseignantEntity;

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

  /** Remplace le tableau `chapitreIds` de lib/domain.ts par une vraie table de jonction. */
  @ManyToMany(() => ChapitreEntity)
  @JoinTable({
    name: "fiches_chapitres",
    joinColumn: { name: "fiche_id", referencedColumnName: "id" },
    inverseJoinColumn: { name: "chapitre_id", referencedColumnName: "id" },
  })
  chapitres!: ChapitreEntity[];

  /** Tracé manuscrit (CU3) et empreinte qui le lie au contenu signé - absents avant la signature. */
  @Column("jsonb", { nullable: true })
  signature!: SignatureManuscrite | null;

  @Column("text", { nullable: true })
  empreinteSignature!: string | null;
}
