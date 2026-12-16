import { Column, Entity, PrimaryColumn } from "typeorm";

/**
 * Réglage de la plateforme modifiable par le super administrateur (CU45, RG42). Une valeur enregistrée ici
 * remplace celle de la configuration du serveur ; sans ligne, c'est la configuration du serveur qui s'applique.
 * Les secrets (clé de chiffrement, jetons du fournisseur SMS) n'ont jamais de ligne ici.
 */
@Entity({ name: "parametres" })
export class ParametreEntity {
  @PrimaryColumn({ type: "text", primaryKeyConstraintName: "PK_parametres" })
  cle!: string;

  @Column("text")
  valeur!: string;

  @Column("timestamptz", { default: () => "now()" })
  modifieLe!: Date;

  @Column("text", { nullable: true })
  modifiePar!: string | null;
}
