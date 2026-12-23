import { Column, Entity, Index, JoinColumn, ManyToOne, PrimaryColumn } from "typeorm";
import { EtudiantEntity } from "../../identity/entities/etudiant.entity.js";
import type { InscriptionEntity } from "./inscription.entity.js";

export const ROLE_BUREAU = ["delegue", "sous_delegue"] as const;
export type RoleBureau = (typeof ROLE_BUREAU)[number];

/**
 * `BureauDeClasse` du diagramme de classes : le mandat d'un élu (délégué ou sous-délégué), rattaché à l'ÉTUDIANT
 * élu (`etudiantId`). La classe et l'année du mandat se lisent dans l'inscription de l'étudiant pour l'année
 * académique qui contient la date d'élection (les années ne se chevauchent jamais, l'inscription est unique par
 * étudiant et par année). Table append-only : une élection n'écrase jamais la précédente ; « qui est en exercice »
 * se dérive en prenant la plus récente `dateElection` par (classe, année, rôle) (voir `dossier/mandat.ts`).
 */
@Entity({ name: "bureaux_de_classe" })
/** Une seule élection par étudiant, par rôle et par date. */
@Index("UQ_bureaux_election", ["etudiantId", "role", "dateElection"], { unique: true })
export class BureauDeClasseEntity {
  @PrimaryColumn("text")
  id!: string;

  @Index()
  @Column("text")
  etudiantId!: string;
  @ManyToOne(() => EtudiantEntity, { onDelete: "RESTRICT", nullable: false })
  @JoinColumn({ name: "etudiantId" })
  etudiant!: EtudiantEntity;

  @Column({ type: "enum", enum: ROLE_BUREAU, enumName: "role_bureau" })
  role!: RoleBureau;

  @Column("date")
  dateElection!: string;

  /** Inscription de l'élu pour l'année de l'élection : pas une colonne, elle est jointe par `requeteMandats`
   * (`dossier/mandat.ts`) et donne la classe et l'année du mandat. */
  inscription?: InscriptionEntity;
}
