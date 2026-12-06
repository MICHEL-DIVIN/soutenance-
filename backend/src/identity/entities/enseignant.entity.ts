import { ChildEntity, Column } from "typeorm";
import { UtilisateurEntity } from "./utilisateur.entity.js";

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
}
