import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, Patch, Post, Query } from "@nestjs/common";
import { Roles } from "./decorators/roles.decorator.js";
import { CurrentUser } from "./decorators/current-user.decorator.js";
import { AdministrationService } from "./services/administration.service.js";
import { AttribuerRoleDto, CreerPersonnelDto } from "./dto/administration.dto.js";
import type { UtilisateurEntity } from "../identity/entities/utilisateur.entity.js";

/** Administrateur uniquement : gestion des comptes et des droits (CU40 à CU43) et des connexions (CU46).
 * Chaque action qui change quelque chose est inscrite au journal (RG41). */
@Roles("administrateur")
@Controller("administration")
export class AdministrationController {
  constructor(private readonly administration: AdministrationService) {}

  /** CU40 : consulter tous les comptes. */
  @Get("comptes")
  lister(@Query("recherche") recherche?: string) {
    return this.administration.listerComptes(recherche);
  }

  /** CU41 : créer un compte du service de la scolarité ou du service pédagogique. */
  @Post("personnel")
  @HttpCode(HttpStatus.CREATED)
  creerPersonnel(@Body() corps: CreerPersonnelDto, @CurrentUser() auteur: UtilisateurEntity) {
    return this.administration.creerPersonnel(corps, auteur);
  }

  /** CU42 : donner ou retirer un rôle administratif à un enseignant. */
  @Patch("enseignants/:id/role")
  attribuerRole(@Param("id") id: string, @Body() corps: AttribuerRoleDto, @CurrentUser() auteur: UtilisateurEntity) {
    return this.administration.attribuerRole(id, corps.roleAdministratif, auteur);
  }

  /** CU43 : suspendre ou réactiver un compte. */
  @Post("comptes/:id/suspension")
  @HttpCode(HttpStatus.OK)
  async suspendre(@Param("id") id: string, @CurrentUser() auteur: UtilisateurEntity) {
    await this.administration.suspendre(id, auteur);
    return { ok: true };
  }

  @Post("comptes/:id/reactivation")
  @HttpCode(HttpStatus.OK)
  async reactiver(@Param("id") id: string, @CurrentUser() auteur: UtilisateurEntity) {
    await this.administration.reactiver(id, auteur);
    return { ok: true };
  }

  /** CU46 : fermer les sessions d'un compte ; CU56 : réinitialiser son mot de passe. */
  @Get("comptes/:id/sessions")
  sessions(@Param("id") id: string) {
    return this.administration.sessionsDe(id);
  }

  @Delete("comptes/:id/sessions/:sessionId")
  @HttpCode(HttpStatus.OK)
  async fermerSession(@Param("id") id: string, @Param("sessionId") sessionId: string, @CurrentUser() auteur: UtilisateurEntity) {
    await this.administration.fermerSession(id, sessionId, auteur);
    return { ok: true };
  }

  @Post("comptes/:id/deconnexion")
  @HttpCode(HttpStatus.OK)
  async fermerSessions(@Param("id") id: string, @CurrentUser() auteur: UtilisateurEntity) {
    await this.administration.fermerSessions(id, auteur);
    return { ok: true };
  }

  // CU56 : réinitialiser le mot de passe d'un compte.
  @Post("comptes/:id/mot-de-passe")
  @HttpCode(HttpStatus.OK)
  async reinitialiserMotDePasse(@Param("id") id: string, @CurrentUser() auteur: UtilisateurEntity) {
    await this.administration.reinitialiserMotDePasse(id, auteur);
    return { ok: true };
  }
}
