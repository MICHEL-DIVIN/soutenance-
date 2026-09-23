import { Body, Controller, HttpCode, HttpStatus, Post } from "@nestjs/common";
import { Roles } from "./decorators/roles.decorator.js";
import { ComptesService } from "./services/comptes.service.js";
import { CreerEnseignantDto } from "./dto/creer-enseignant.dto.js";

@Controller("enseignants")
export class EnseignantsController {
  constructor(private readonly comptes: ComptesService) {}

  /** CU21 — direction uniquement. */
  @Roles("direction")
  @Post()
  @HttpCode(HttpStatus.CREATED)
  async creer(@Body() corps: CreerEnseignantDto) {
    return this.comptes.creerEnseignant(corps);
  }
}
