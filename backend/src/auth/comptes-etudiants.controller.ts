import { Controller, Get, HttpCode, HttpStatus, Param, Post, Query } from "@nestjs/common";
import { Roles } from "./decorators/roles.decorator.js";
import { ComptesService } from "./services/comptes.service.js";

/** CU35 (sous-ensemble « comptes » — la création de compte étudiant se fait via l'inscription, module Dossier). */
@Controller("comptes-etudiants")
@Roles("scolarite")
export class ComptesEtudiantsController {
  constructor(private readonly comptes: ComptesService) {}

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
  async suspendre(@Param("id") id: string) {
    await this.comptes.suspendre(id);
    return { ok: true };
  }

  @Post(":id/reactivation")
  @HttpCode(HttpStatus.OK)
  async reactiver(@Param("id") id: string) {
    await this.comptes.reactiver(id);
    return { ok: true };
  }

  @Post(":id/annulation-activation")
  @HttpCode(HttpStatus.OK)
  async annulerActivation(@Param("id") id: string) {
    await this.comptes.annulerActivation(id);
    return { ok: true };
  }

  @Post(":id/reinitialisation-appareil")
  @HttpCode(HttpStatus.OK)
  async reinitialiserAppareil(@Param("id") id: string) {
    await this.comptes.reinitialiserAppareil(id);
    return { ok: true };
  }
}
