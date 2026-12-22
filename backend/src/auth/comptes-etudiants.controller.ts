import { Controller, Get, HttpCode, HttpStatus, Param, Post, Query } from "@nestjs/common";
import { Roles } from "./decorators/roles.decorator.js";
import { ComptesService } from "./services/comptes.service.js";
import { CurrentUser } from "./decorators/current-user.decorator.js";
import type { UtilisateurEntity } from "../identity/entities/utilisateur.entity.js";
import { JournalService } from "../systeme/journal.service.js";

/** Comptes étudiants (la création de compte étudiant se fait via l'inscription, module Dossier). */
@Controller("comptes-etudiants")
@Roles("scolarite")
export class ComptesEtudiantsController {
  constructor(
    private readonly comptes: ComptesService,
    private readonly journal: JournalService,
  ) {}

  @Get()
  lister(@Query("recherche") recherche?: string) {
    return this.comptes.listerComptesEtudiants(recherche);
  }

  /** Adoption de l'application par classe (année en cours) : comptes activés, téléphones liés, notifications. */
  @Get("adoption")
  adoption() {
    return this.comptes.adoption();
  }

  @Post(":id/suspension")
  @HttpCode(HttpStatus.OK)
  async suspendre(@Param("id") id: string, @CurrentUser() auteur: UtilisateurEntity) {
    await this.comptes.suspendre(id);
    await this.journal.noterSurCompte(auteur, "compte_suspendu", id);
    return { ok: true };
  }

  @Post(":id/reactivation")
  @HttpCode(HttpStatus.OK)
  async reactiver(@Param("id") id: string, @CurrentUser() auteur: UtilisateurEntity) {
    await this.comptes.reactiver(id);
    await this.journal.noterSurCompte(auteur, "compte_reactive", id);
    return { ok: true };
  }

  @Post(":id/annulation-activation")
  @HttpCode(HttpStatus.OK)
  async annulerActivation(@Param("id") id: string, @CurrentUser() auteur: UtilisateurEntity) {
    await this.comptes.annulerActivation(id);
    await this.journal.noterSurCompte(auteur, "activation_annulee", id);
    return { ok: true };
  }

  /** Code d'activation, montré une seule fois à la scolarité, qui le remet à l'étudiant. */
  @Post(":id/code-activation")
  @HttpCode(HttpStatus.OK)
  async codeActivation(@Param("id") id: string, @CurrentUser() auteur: UtilisateurEntity) {
    const r = await this.comptes.codeActivation(id);
    await this.journal.noterSurCompte(auteur, "code_activation_remis", id);
    return r;
  }

  @Post(":id/reinitialisation-appareil")
  @HttpCode(HttpStatus.OK)
  async reinitialiserAppareil(@Param("id") id: string, @CurrentUser() auteur: UtilisateurEntity) {
    await this.comptes.reinitialiserAppareil(id);
    await this.journal.noterSurCompte(auteur, "telephone_reinitialise", id);
    return { ok: true };
  }
}
