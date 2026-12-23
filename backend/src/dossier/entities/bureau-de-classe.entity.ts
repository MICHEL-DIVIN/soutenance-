import { Column, Entity, Index, JoinColumn, ManyToOne, PrimaryColumn } from "typeorm";
import { InscriptionEntity } from "./inscription.entity.js";

export const ROLE_BUREAU = ["delegue", "sous_delegue"] as const;
export type RoleBureau = (typeof ROLE_BUREAU)[number];

/**
 * `BureauDeClasse` du diagramme de classes : le mandat d'un élu (délégué ou sous-délégué). Il est rattaché à
 * l'INSCRIPTION de l'élu, qui donne l'étudiant, la classe et l'année : plus de colonnes etudiantId, classeId,
 * anneeId. Table append-only : une élection n'écrase jamais la précédente ; « qui est en exercice » se dérive en
 * prenant la plus récente `dateElection` par (classe, année, rôle) de l'inscription (voir `dossier/mandat.ts`).
 */
@Entity({ name: "bureaux_de_classe" })
/** Une seule élection par inscription, par rôle et par date. */
@Index("UQ_bureaux_election", ["inscriptionId", "role", "dateElection"], { unique: true })
export class BureauDeClasseEntity {
  @PrimaryColumn("text")
  id!: string;

  @Index()
  @Column("text")
  inscriptionId!: string;
  @ManyToOne(() => InscriptionEntity, { onDelete: "RESTRICT", nullable: false })
  @JoinColumn({ name: "inscriptionId" })
  inscription!: InscriptionEntity;

  @Column({ type: "enum", enum: ROLE_BUREAU, enumName: "role_bureau" })
  role!: RoleBureau;

  @Column("date")
  dateElection!: string;
}
