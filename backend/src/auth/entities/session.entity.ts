import { Column, CreateDateColumn, Entity, Index, JoinColumn, ManyToOne, PrimaryColumn } from "typeorm";
import { CLIENT_SESSION, type ClientSession } from "./enums.js";
import { UtilisateurEntity } from "../../identity/entities/utilisateur.entity.js";

/**
 * Remplace `SessionStockee` de `lib/server/db.ts`. Deux durcissements par rapport à l'existant :
 *   - `tokenHash` (SHA-256 du jeton, jamais le jeton brut) au lieu de stocker le token en clair ;
 *   - `expiresAt` (7 jours, aligné sur le `maxAge` du cookie web actuel) - aujourd'hui une session ne
 *     expire jamais côté serveur, un vrai trou de sécurité comblé ici.
 * Le token opaque reste la stratégie d'auth (pas de JWT) : c'est la seule façon simple de garder la propriété
 * « changer le mot de passe invalide instantanément toutes les sessions » (voir AuthService).
 */
@Entity({ name: "sessions" })
export class SessionEntity {
  @PrimaryColumn("text")
  id!: string;

  @Index({ unique: true })
  @Column("text")
  tokenHash!: string;

  @Index()
  @Column("text")
  utilisateurId!: string;

  /** Une session est supprimée avec son utilisateur (ex. CU35 suppression de compte) - contrainte FK réelle,
   * ce que le datastore JSON ne pouvait pas garantir. */
  @ManyToOne(() => UtilisateurEntity, { onDelete: "CASCADE", nullable: false })
  @JoinColumn({ name: "utilisateurId" })
  utilisateur!: UtilisateurEntity;

  @Column({ type: "enum", enum: CLIENT_SESSION, enumName: "client_session" })
  client!: ClientSession;

  @CreateDateColumn({ type: "timestamptz" })
  creeLe!: Date;

  @Column("timestamptz")
  expiresAt!: Date;
}
