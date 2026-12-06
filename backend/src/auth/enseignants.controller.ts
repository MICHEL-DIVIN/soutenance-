import { Body, Controller, Get, HttpCode, HttpStatus, Param, Patch, Post, Query } from "@nestjs/common";
import { Roles } from "./decorators/roles.decorator.js";
import { ComptesService } from "./services/comptes.service.js";
import { CreerEnseignantDto } from "./dto/creer-enseignant.dto.js";
import { ModifierEnseignantDto } from "./dto/modifier-enseignant.dto.js";

/** CU21 (création) + gestion du compte (lecture, correction, suspension) - direction uniquement : la gestion
 * du personnel enseignant est une prérogative de la direction, à la différence des comptes étudiants
 * (`ComptesEtudiantsController`, scolarité). */
@Roles("direction")
@Controller("enseignants")
export class EnseignantsController {
  constructor(private readonly comptes: ComptesService) {}

  @Get()
  lister(@Query("recherche") recherche?: string) {
    return this.comptes.listerComptesEnseignants(recherche);
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  async creer(@Body() corps: CreerEnseignantDto) {
    return this.comptes.creerEnseignant(corps);
  }

  @Get(":id")
  obtenir(@Param("id") id: string) {
    return this.comptes.compteEnseignant(id);
  }

  @Patch(":id")
  modifier(@Param("id") id: string, @Body() dto: ModifierEnseignantDto) {
    return this.comptes.modifierEnseignant(id, dto);
  }

  @Post(":id/suspension")
  @HttpCode(HttpStatus.OK)
  async suspendre(@Param("id") id: string) {
    await this.comptes.suspendreEnseignant(id);
    return { ok: true };
  }

  @Post(":id/reactivation")
  @HttpCode(HttpStatus.OK)
  async reactiver(@Param("id") id: string) {
    await this.comptes.reactiverEnseignant(id);
    return { ok: true };
  }

  @Post(":id/reinitialisation-appareil")
  @HttpCode(HttpStatus.OK)
  async reinitialiserAppareil(@Param("id") id: string) {
    await this.comptes.reinitialiserAppareilEnseignant(id);
    return { ok: true };
  }
}
