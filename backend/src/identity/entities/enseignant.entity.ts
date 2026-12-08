import { ChildEntity, Column, JoinColumn, ManyToOne } from "typeorm";
import { UtilisateurEntity } from "./utilisateur.entity.js";
import { DepartementEntity } from "../../planification/entities/departement.entity.js";

/**
 * `roleAdministratif` permet à un enseignant de cumuler un rôle Direction/Scolarité sur le MÊME compte
 * (voir `deriverRoles` dans auth/services) - jamais un enum strict côté entité, le format exact (ex.
 * `"Direction"`/`"Gestionnaire de scolarité"`) est vérifié à la dérivation des rôles, pas ici.
 */
@ChildEntity("enseignant")
export class EnseignantEntity extends UtilisateurEntity {
  @Column("text")
  matricule!: string;

  @Column("text")
  specialite!: string;

  @Column("text", { nullable: true })
  roleAdministratif!: string | null;

  /** Département de rattachement (ex. Mathématiques) - information, sans droit particulier. Facultatif : un
   * vacataire peut n'en avoir aucun. Repasse à `null` si le département est supprimé. */
  @Column("text", { nullable: true })
  departementId!: string | null;

  @ManyToOne(() => DepartementEntity, { onDelete: "SET NULL", nullable: true })
  @JoinColumn({ name: "departementId" })
  departement!: DepartementEntity | null;
}
