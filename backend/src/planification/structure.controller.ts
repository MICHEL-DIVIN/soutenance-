import { Body, Controller, Delete, HttpCode, HttpStatus, Param, Patch, Post } from "@nestjs/common";
import { Roles } from "../auth/decorators/roles.decorator.js";
import { StructureService } from "./services/structure.service.js";
import { CreerDepartementDto, ModifierDepartementDto } from "./dto/departement.dto.js";
import { CreerClasseDto, ModifierClasseDto } from "./dto/classe.dto.js";
import { CreerUeDto, ModifierUeDto } from "./dto/ue.dto.js";
import { CreerChapitreDto, DeplacerChapitreDto, ModifierChapitreDto } from "./dto/chapitre.dto.js";
import { CreerSalleDto, ModifierSalleDto } from "./dto/salle.dto.js";
import { CreerAnneeDto, ModifierAnneeDto, CreerSemestreDto, ModifierSemestreDto } from "./dto/annee-semestre.dto.js";

/** CU10 — gestion de la structure académique. Toutes les routes sont réservées à la direction. */
@Roles("direction")
@Controller()
export class StructureController {
  constructor(private readonly structure: StructureService) {}

  @Post("departements")
  creerDepartement(@Body() dto: CreerDepartementDto) {
    return this.structure.creerDepartement(dto);
  }
  @Patch("departements/:id")
  modifierDepartement(@Param("id") id: string, @Body() dto: ModifierDepartementDto) {
    return this.structure.modifierDepartement(id, dto);
  }
  @Delete("departements/:id")
  @HttpCode(HttpStatus.NO_CONTENT)
  supprimerDepartement(@Param("id") id: string) {
    return this.structure.supprimerDepartement(id);
  }

  @Post("classes")
  creerClasse(@Body() dto: CreerClasseDto) {
    return this.structure.creerClasse(dto);
  }
  @Patch("classes/:id")
  modifierClasse(@Param("id") id: string, @Body() dto: ModifierClasseDto) {
    return this.structure.modifierClasse(id, dto);
  }
  @Delete("classes/:id")
  @HttpCode(HttpStatus.NO_CONTENT)
  supprimerClasse(@Param("id") id: string) {
    return this.structure.supprimerClasse(id);
  }

  @Post("ues")
  creerUe(@Body() dto: CreerUeDto) {
    return this.structure.creerUe(dto);
  }
  @Patch("ues/:id")
  modifierUe(@Param("id") id: string, @Body() dto: ModifierUeDto) {
    return this.structure.modifierUe(id, dto);
  }
  @Delete("ues/:id")
  @HttpCode(HttpStatus.NO_CONTENT)
  supprimerUe(@Param("id") id: string) {
    return this.structure.supprimerUe(id);
  }

  @Post("chapitres")
  creerChapitre(@Body() dto: CreerChapitreDto) {
    return this.structure.creerChapitre(dto);
  }
  @Patch("chapitres/:id")
  modifierChapitre(@Param("id") id: string, @Body() dto: ModifierChapitreDto) {
    return this.structure.modifierChapitre(id, dto);
  }
  @Post("chapitres/:id/deplacement")
  @HttpCode(HttpStatus.OK)
  deplacerChapitre(@Param("id") id: string, @Body() dto: DeplacerChapitreDto) {
    return this.structure.deplacerChapitre(id, dto.ordre);
  }
  @Delete("chapitres/:id")
  @HttpCode(HttpStatus.NO_CONTENT)
  supprimerChapitre(@Param("id") id: string) {
    return this.structure.supprimerChapitre(id);
  }

  @Post("salles")
  creerSalle(@Body() dto: CreerSalleDto) {
    return this.structure.creerSalle(dto);
  }
  @Patch("salles/:id")
  modifierSalle(@Param("id") id: string, @Body() dto: ModifierSalleDto) {
    return this.structure.modifierSalle(id, dto);
  }
  @Delete("salles/:id")
  @HttpCode(HttpStatus.NO_CONTENT)
  supprimerSalle(@Param("id") id: string) {
    return this.structure.supprimerSalle(id);
  }

  @Post("annees")
  creerAnnee(@Body() dto: CreerAnneeDto) {
    return this.structure.creerAnnee(dto);
  }
  @Patch("annees/:id")
  modifierAnnee(@Param("id") id: string, @Body() dto: ModifierAnneeDto) {
    return this.structure.modifierAnnee(id, dto);
  }
  @Delete("annees/:id")
  @HttpCode(HttpStatus.NO_CONTENT)
  supprimerAnnee(@Param("id") id: string) {
    return this.structure.supprimerAnnee(id);
  }

  @Post("semestres")
  creerSemestre(@Body() dto: CreerSemestreDto) {
    return this.structure.creerSemestre(dto);
  }
  @Patch("semestres/:id")
  modifierSemestre(@Param("id") id: string, @Body() dto: ModifierSemestreDto) {
    return this.structure.modifierSemestre(id, dto);
  }
  @Delete("semestres/:id")
  @HttpCode(HttpStatus.NO_CONTENT)
  supprimerSemestre(@Param("id") id: string) {
    return this.structure.supprimerSemestre(id);
  }
}
