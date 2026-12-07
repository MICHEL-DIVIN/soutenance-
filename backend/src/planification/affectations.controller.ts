import { Body, Controller, Delete, HttpCode, HttpStatus, Param, Post } from "@nestjs/common";
import { Roles } from "../auth/decorators/roles.decorator.js";
import { AffectationsService } from "./services/affectations.service.js";
import { RetraitEnseignantDto, TransfertEnseignantDto } from "./dto/affectation.dto.js";

/** Affectation des enseignants d'une année à l'autre : changement d'enseignant, retrait, suppression - direction seule. */
@Roles("direction")
@Controller("enseignants")
export class AffectationsController {
  constructor(private readonly affectations: AffectationsService) {}

  @Post(":id/transfert")
  @HttpCode(HttpStatus.OK)
  transferer(@Param("id") id: string, @Body() dto: TransfertEnseignantDto) {
    return this.affectations.transferer(id, dto);
  }

  @Post(":id/retrait")
  @HttpCode(HttpStatus.OK)
  retirer(@Param("id") id: string, @Body() dto: RetraitEnseignantDto) {
    return this.affectations.retirer(id, dto);
  }

  @Delete(":id")
  @HttpCode(HttpStatus.NO_CONTENT)
  async supprimer(@Param("id") id: string) {
    await this.affectations.supprimer(id);
  }
}
