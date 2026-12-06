import { Column, CreateDateColumn, Entity, Index, JoinColumn, ManyToOne, PrimaryColumn } from "typeorm";
import { UtilisateurEntity } from "../../identity/entities/utilisateur.entity.js";
import { SessionEntity } from "../../auth/entities/session.entity.js";

export const PLATEFORMES_PUSH = ["android", "ios"] as const;
export type PlateformePush = (typeof PLATEFORMES_PUSH)[number];

/**
 * Jeton Expo Push d'un téléphone (« ExponentPushToken[…] »), enregistré par l'application mobile à la connexion.
 *
 * Rattaché à la SESSION qui l'a enregistré, pas seulement au compte : se déconnecter, changer de mot de passe,
 * être suspendu ou laisser expirer sa session supprime la session, donc le jeton (cascade) - un téléphone
 * déconnecté ne reçoit plus rien, sans qu'aucun code n'ait à y penser. Un même téléphone qui se reconnecte
 * réutilise sa ligne (jeton unique).
 */
@Entity({ name: "jetons_push" })
export class JetonPushEntity {
  @PrimaryColumn("text")
  id!: string;

  @Index("UQ_jetons_push_jeton", { unique: true })
  @Column("text")
  jeton!: string;

  @Index("IDX_jetons_push_utilisateur")
  @Column("text")
  utilisateurId!: string;

  @ManyToOne(() => UtilisateurEntity, { onDelete: "CASCADE", nullable: false })
  @JoinColumn({ name: "utilisateurId", foreignKeyConstraintName: "FK_jetons_push_utilisateur" })
  utilisateur!: UtilisateurEntity;

  @Index("IDX_jetons_push_session")
  @Column("text")
  sessionId!: string;

  @ManyToOne(() => SessionEntity, { onDelete: "CASCADE", nullable: false })
  @JoinColumn({ name: "sessionId", foreignKeyConstraintName: "FK_jetons_push_session" })
  session!: SessionEntity;

  @Column({ type: "enum", enum: PLATEFORMES_PUSH, enumName: "plateforme_push" })
  plateforme!: PlateformePush;

  @CreateDateColumn({ type: "timestamptz" })
  creeLe!: Date;

  /** Dernier enregistrement par l'application (à chaque ouverture) : un jeton jamais revu peut être purgé. */
  @Column("timestamptz")
  vuLe!: Date;
}
