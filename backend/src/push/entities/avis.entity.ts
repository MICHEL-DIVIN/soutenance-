import { Column, CreateDateColumn, Entity, Index, JoinColumn, ManyToOne, PrimaryColumn } from "typeorm";
import { UtilisateurEntity } from "../../identity/entities/utilisateur.entity.js";

/** Type réservé aux marqueurs « lu » des notifications calculées à la demande (jamais listé comme avis). */
export const TYPE_MARQUEUR_LU = "ETAT";

/**
 * Un avis adressé à une personne : l'historique de ce qui lui a été notifié (push compris) et son état de lecture.
 *
 * - Chaque push envoyé en laisse une trace ici : le téléphone peut être éteint, la personne retrouve l'avis dans
 *   l'application, et le compteur de non-lus retombe quand elle l'a lu (`luLe`).
 * - `cle` empêche d'envoyer deux fois le même avis à la même personne (ex. le rappel d'une séance) : unique par
 *   utilisateur quand elle est renseignée.
 * - Les notifications calculées à la demande (« 3 justificatifs en attente ») n'ont pas de ligne propre : lues,
 *   elles laissent un marqueur (`type = ETAT`, `cle` = empreinte du texte), qui retombe de lui-même dès que le
 *   texte change (le compte a bougé = nouvelle notification).
 */
@Entity({ name: "avis" })
@Index("UQ_avis_utilisateur_cle", ["utilisateurId", "cle"], { unique: true, where: `"cle" IS NOT NULL` })
@Index("IDX_avis_utilisateur_date", ["utilisateurId", "creeLe"])
export class AvisEntity {
  @PrimaryColumn("text")
  id!: string;

  @Column("text")
  utilisateurId!: string;

  @ManyToOne(() => UtilisateurEntity, { onDelete: "CASCADE", nullable: false })
  @JoinColumn({ name: "utilisateurId", foreignKeyConstraintName: "FK_avis_utilisateur" })
  utilisateur!: UtilisateurEntity;

  @Column("text")
  type!: string;

  @Column("text")
  titre!: string;

  @Column("text")
  corps!: string;

  @Column("text")
  lien!: string;

  @Column("text", { nullable: true })
  cle!: string | null;

  @CreateDateColumn({ type: "timestamptz" })
  creeLe!: Date;

  @Column("timestamptz", { nullable: true })
  luLe!: Date | null;
}
