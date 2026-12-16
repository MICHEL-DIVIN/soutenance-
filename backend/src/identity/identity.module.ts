import { Module } from "@nestjs/common";
import { TypeOrmModule } from "@nestjs/typeorm";
import { UtilisateurEntity } from "./entities/utilisateur.entity.js";
import { EnseignantEntity } from "./entities/enseignant.entity.js";
import { EtudiantEntity } from "./entities/etudiant.entity.js";
import { PersonnelAdministratifEntity } from "./entities/personnel-administratif.entity.js";
import { ParentEntity } from "./entities/parent.entity.js";
import { AdministrateurEntity } from "./entities/administrateur.entity.js";

/**
 * Entités/repositories « utilisateur » partagés par tous les modules métier (aucun contrôleur ici - voir
 * `ComptesModule` pour la couche HTTP). Importé par `AuthModule` et par chaque module qui a besoin de
 * résoudre un utilisateur (guards, etc.).
 */
@Module({
  imports: [TypeOrmModule.forFeature([UtilisateurEntity, EnseignantEntity, EtudiantEntity, PersonnelAdministratifEntity, AdministrateurEntity, ParentEntity])],
  exports: [TypeOrmModule],
})
export class IdentityModule {}
