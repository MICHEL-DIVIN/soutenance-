import { Body, Controller, Delete, HttpCode, HttpStatus, Param, Patch, Post } from "@nestjs/common";
import { Roles } from "../auth/decorators/roles.decorator.js";
import { EvenementsAcademiquesService } from "./services/evenements-academiques.service.js";
import { CreerEvenementAcademiqueDto, ModifierEvenementAcademiqueDto } from "./dto/evenement-academique.dto.js";

/** CU37 - direction uniquement. La lecture passe par `/referentiel` (`evenementsAcademiques`), pas de GET ici. */
@Roles("direction")
@Controller("evenements-academiques")
export class EvenementsAcademiquesController {
  constructor(private readonly evenements: EvenementsAcademiquesService) {}

  @Post()
  @HttpCode(HttpStatus.CREATED)
  creer(@Body() dto: CreerEvenementAcademiqueDto) {
    return this.evenements.creer(dto);
  }

  // CU54 : modifier un événement académique.
  @Patch(":id")
  modifier(@Param("id") id: string, @Body() dto: ModifierEvenementAcademiqueDto) {
    return this.evenements.modifier(id, dto);
  }

  // CU55 : supprimer un événement académique.
  @Delete(":id")
  @HttpCode(HttpStatus.NO_CONTENT)
  supprimer(@Param("id") id: string) {
    return this.evenements.supprimer(id);
  }
}
