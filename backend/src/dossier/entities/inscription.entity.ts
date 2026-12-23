import { Column, Entity, Index, JoinColumn, ManyToOne, PrimaryColumn } from "typeorm";
import { EtudiantEntity } from "../../identity/entities/etudiant.entity.js";
import { ClasseAnneeEntity } from "../../planification/entities/classe-annee.entity.js";
import { STATUT_INSCRIPTION, type StatutInscription } from "./enums.js";

/**
 * Inscription d'un étudiant dans une classe d'une année (table `inscription` du modèle) : la classe ET l'année se
 * lisent dans `classeAnneeId`. Unique par (étudiant, classe de l'année). Règle d'eduKa en plus, contrôlée par
 * `InscriptionsService` (la base ne la porte plus, l'année n'étant plus une colonne de l'inscription) : une seule
 * inscription par étudiant et par année - sinon il serait dans deux classes et marqué absent dans les deux.
 */
@Entity({ name: "inscriptions" })
@Index("UQ_inscriptions_etudiant_classe_annee", ["etudiantId", "classeAnneeId"], { unique: true })
export class InscriptionEntity {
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

  @Column("date")
  dateInscription!: string;

  @Column({ type: "enum", enum: STATUT_INSCRIPTION, enumName: "statut_inscription", default: "actif" })
  statut!: StatutInscription;
}
