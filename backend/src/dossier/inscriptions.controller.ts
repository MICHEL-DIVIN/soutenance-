import { Body, Controller, Param, Patch, Post } from "@nestjs/common";
import { Roles } from "../auth/decorators/roles.decorator.js";
import { InscriptionsService } from "./services/inscriptions.service.js";
import { CreerInscriptionDto, ModifierInscriptionDto } from "./dto/inscription.dto.js";

/** CU9 (sous-ensemble) — scolarité uniquement. Le reste du module Dossier (comptes étudiants, parents,
 * bureau de classe) suit dans une passe dédiée. */
@Roles("scolarite")
@Controller("inscriptions")
export class InscriptionsController {
  constructor(private readonly inscriptions: InscriptionsService) {}

  @Post()
  creer(@Body() dto: CreerInscriptionDto) {
    return this.inscriptions.creer(dto);
  }

  @Patch(":id")
  modifier(@Param("id") id: string, @Body() dto: ModifierInscriptionDto) {
    return this.inscriptions.modifier(id, dto);
  }
}
