import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, Patch, Post, Query } from "@nestjs/common";
import { Roles } from "../auth/decorators/roles.decorator.js";
import { ContenusService } from "./services/contenus.service.js";
import { CreerContenuDto, DeplacerContenuDto, ModifierContenuDto } from "./dto/contenu.dto.js";

/** Contenus notionnels des ECUE : la division des affaires pédagogiques (rôle « direction ») les saisit ; tout
 * utilisateur connecté peut les lire (le délégué les coche dans la fiche de cours). */
@Controller("contenus")
export class ContenusController {
  constructor(private readonly contenus: ContenusService) {}

  @Get()
  lister(@Query("ecueId") ecueId?: string) {
    return this.contenus.lister(ecueId);
  }

  @Roles("direction")
  @Post()
  creer(@Body() dto: CreerContenuDto) {
    return this.contenus.creer(dto);
  }

  @Roles("direction")
  @Patch(":id")
  modifier(@Param("id") id: string, @Body() dto: ModifierContenuDto) {
    return this.contenus.modifier(id, dto);
  }

  @Roles("direction")
  @Post(":id/deplacement")
  @HttpCode(HttpStatus.OK)
  deplacer(@Param("id") id: string, @Body() dto: DeplacerContenuDto) {
    return this.contenus.deplacer(id, dto.ordre);
  }

  @Roles("direction")
  @Delete(":id")
  @HttpCode(HttpStatus.NO_CONTENT)
  supprimer(@Param("id") id: string) {
    return this.contenus.supprimer(id);
  }
}
