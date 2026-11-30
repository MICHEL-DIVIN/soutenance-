import { Column, CreateDateColumn, Entity, Index, JoinColumn, ManyToOne, PrimaryColumn } from "typeorm";
import { UtilisateurEntity } from "../../identity/entities/utilisateur.entity.js";

/**
 * Appareils (téléphone, navigateur) depuis lesquels un compte s'est déjà connecté. Mécanisme technique de
 * sécurité, comme les sessions : pas de classe métier. Sert à prévenir le titulaire quand son compte s'ouvre
 * depuis un appareil jamais vu (voir `AuthService.verifierAppareil`).
 *
 * Seule l'empreinte de l'appareil est gardée (SHA-256), jamais l'identifiant brut ; la description lisible
 * (« Chrome sur Windows », « Samsung SM-A155F · Android 14 ») apparaît dans l'alerte.
 */
@Entity({ name: "appareils_connus" })
@Index("UQ_appareils_connus_utilisateur_empreinte", ["utilisateurId", "empreinte"], { unique: true })
export class AppareilConnuEntity {
  @PrimaryColumn("text")
  id!: string;

  @Index("IDX_appareils_connus_utilisateur")
  @Column("text")
  utilisateurId!: string;

  @ManyToOne(() => UtilisateurEntity, { onDelete: "CASCADE", nullable: false })
  @JoinColumn({ name: "utilisateurId" })
  utilisateur!: UtilisateurEntity;

  @Column("text")
  empreinte!: string;

  @Column("text")
  description!: string;

  @CreateDateColumn({ type: "timestamptz" })
  premiereConnexion!: Date;

  @Column("timestamptz")
  derniereConnexion!: Date;
}
