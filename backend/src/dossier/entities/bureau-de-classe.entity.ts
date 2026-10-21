import { Column, Entity, Index, JoinColumn, ManyToOne, PrimaryColumn } from "typeorm";
import { EtudiantEntity } from "../../identity/entities/etudiant.entity.js";
import { ClasseEntity } from "../../planification/entities/classe.entity.js";
import { AnneeAcademiqueEntity } from "../../planification/entities/annee-academique.entity.js";

export const ROLE_BUREAU = ["delegue", "sous_delegue"] as const;
export type RoleBureau = (typeof ROLE_BUREAU)[number];

/**
 * Porte `BureauDeClasse` de `lib/domain.ts` (CU15). Table append-only : une élection n'écrase jamais la
 * précédente, « qui est en exercice » se dérive en prenant la plus récente `dateElection` par
 * (classe, année, rôle) — voir `BureauService.detenteurActuel`. Posé ici (comme `InscriptionEntity`) pour les
 * seuls besoins de lecture du module Suivi (CU5 : un délégué doit avoir un mandat actif pour soumettre une
 * fiche) ; la gestion complète des élections reste à construire dans la passe Dossier.
 */
@Entity({ name: "bureaux_de_classe" })
@Index(["classeId", "anneeId", "role"])
/** Une seule élection par (classe, année, rôle) et par date : deux élections le même jour seraient indépartageables. */
@Index("UQ_bureaux_election", ["classeId", "anneeId", "role", "dateElection"], { unique: true })
export class BureauDeClasseEntity {
  @PrimaryColumn("text")
  id!: string;

  @Index()
  @Column("text")
  classeId!: string;
  @ManyToOne(() => ClasseEntity, { onDelete: "RESTRICT", nullable: false })
  @JoinColumn({ name: "classeId" })
  classe!: ClasseEntity;

  @Index()
  @Column("text")
  anneeId!: string;
  @ManyToOne(() => AnneeAcademiqueEntity, { onDelete: "RESTRICT", nullable: false })
  @JoinColumn({ name: "anneeId" })
  annee!: AnneeAcademiqueEntity;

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
}
