import { Column, CreateDateColumn, Entity, Index, JoinColumn, ManyToOne, PrimaryColumn } from "typeorm";
import { transformerChiffre } from "../../common/util/transformer-chiffre.js";
import { OBJET_CODE, type ObjetCode } from "./enums.js";
import { UtilisateurEntity } from "../../identity/entities/utilisateur.entity.js";

/**
 * Remplace `CodeVerification` de `lib/server/db.ts` (mot de passe oublié CU26, changement de téléphone CU34).
 * `codeHash` (HMAC à clé serveur) plutôt que le code en clair — un dump de base ne suffit pas à tester les
 * 6 chiffres hors ligne. Les codes restent valides 10 min et limités à 5 tentatives.
 */
@Entity({ name: "codes_verification" })
export class CodeVerificationEntity {
  @PrimaryColumn("text")
  id!: string;

  @Column({ type: "enum", enum: OBJET_CODE, enumName: "objet_code" })
  objet!: ObjetCode;

  @Index()
  @Column("text")
  utilisateurId!: string;

  @ManyToOne(() => UtilisateurEntity, { onDelete: "CASCADE", nullable: false })
  @JoinColumn({ name: "utilisateurId" })
  utilisateur!: UtilisateurEntity;

  @Column("text")
  codeHash!: string;

  @Column("text", { nullable: true, transformer: transformerChiffre })
  nouveauContact!: string | null;

  @CreateDateColumn({ type: "timestamptz" })
  creeLe!: Date;

  @Column("timestamptz")
  expireA!: Date;

  @Column("boolean", { default: false })
  utilise!: boolean;

  @Column("integer", { default: 0 })
  tentatives!: number;
}
