import { Column, Entity, Index, JoinColumn, ManyToOne, PrimaryColumn } from "typeorm";
import { EtudiantEntity } from "../../identity/entities/etudiant.entity.js";
import { ClasseAnneeEntity } from "../../planification/entities/classe-annee.entity.js";

export const ROLE_BUREAU = ["delegue", "sous_delegue"] as const;
export type RoleBureau = (typeof ROLE_BUREAU)[number];

/**
 * Bureau de classe (table `bureau_de_classe` du modèle) : le mandat d'un élu (délégué ou sous-délégué) dans une classe
 * d'une année (`classeAnneeId`). Table append-only : une élection n'écrase jamais la précédente ; « qui est en
 * exercice » se dérive en prenant la plus récente `dateElection` par (classe de l'année, rôle) (voir `dossier/mandat.ts`).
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

  @Index()
  @Column("text")
  classeAnneeId!: string;
  @ManyToOne(() => ClasseAnneeEntity, { onDelete: "RESTRICT", nullable: false })
  @JoinColumn({ name: "classeAnneeId" })
  classeAnnee!: ClasseAnneeEntity;

  @Column({ type: "enum", enum: ROLE_BUREAU, enumName: "role_bureau" })
  role!: RoleBureau;

  @Column("date")
  dateElection!: string;
}
