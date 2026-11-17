import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, Patch, Post, Query, Req } from "@nestjs/common";
import { Roles } from "../auth/decorators/roles.decorator.js";
import { CreneauxService } from "./services/creneaux.service.js";
import { CreerCreneauDto, ModifierCreneauDto } from "./dto/creneau.dto.js";
import type { RequeteAuthentifiee } from "../auth/types.js";
import { lirePerimetre } from "./perimetre.js";

@Controller("creneaux")
export class CreneauxController {
  constructor(private readonly creneaux: CreneauxService) {}

  @Get()
  lister(@Req() requete: RequeteAuthentifiee, @Query("semestreId") semestreId?: string, @Query("classeId") classeId?: string, @Query("perimetre") perimetre?: string) {
    return this.creneaux.lister({ semestreId, classeId }, { roles: requete.roles ?? [], utilisateurId: requete.utilisateur?.id, perimetre: lirePerimetre(perimetre) });
  }

  @Roles("direction")
  @Post()
  creer(@Body() dto: CreerCreneauDto) {
    return this.creneaux.creer(dto);
  }

  @Roles("direction")
  @Patch(":id")
  modifier(@Param("id") id: string, @Body() dto: ModifierCreneauDto) {
    return this.creneaux.modifier(id, dto);
  }

  @Roles("direction")
  @Delete(":id")
  @HttpCode(HttpStatus.NO_CONTENT)
  supprimer(@Param("id") id: string) {
    return this.creneaux.supprimer(id);
  }
}
