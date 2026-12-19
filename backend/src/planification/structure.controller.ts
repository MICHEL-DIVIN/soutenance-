import { Body, Controller, Delete, HttpCode, HttpStatus, Param, Patch, Post } from "@nestjs/common";
import { Roles } from "../auth/decorators/roles.decorator.js";
import { StructureService } from "./services/structure.service.js";
import { CreerDepartementDto, ModifierDepartementDto } from "./dto/departement.dto.js";
import { CreerClasseDto, ModifierClasseDto } from "./dto/classe.dto.js";
import { CreerUeDto, ModifierUeDto } from "./dto/ue.dto.js";
import { CreerChapitreDto, DeplacerChapitreDto, ModifierChapitreDto } from "./dto/chapitre.dto.js";
import { CreerSalleDto, ModifierSalleDto } from "./dto/salle.dto.js";
import { CreerAnneeDto, ModifierAnneeDto, CreerSemestreDto, ModifierSemestreDto } from "./dto/annee-semestre.dto.js";

/** CU10 - consulter la structure académique ; CU49 à CU51 - y ajouter, modifier ou supprimer un élément. Toutes les routes sont réservées à la direction. */
@Roles("direction")
@Controller()
export class StructureController {
  constructor(private readonly structure: StructureService) {}

  // CU49 : ajouter un élément de la structure académique.
  @Post("departements")
  creerDepartement(@Body() dto: CreerDepartementDto) {
    return this.structure.creerDepartement(dto);
  }
  // CU50 : modifier un élément de la structure académique.
  @Patch("departements/:id")
  modifierDepartement(@Param("id") id: string, @Body() dto: ModifierDepartementDto) {
    return this.structure.modifierDepartement(id, dto);
  }
  // CU51 : supprimer un élément de la structure académique.
  @Delete("departements/:id")
  @HttpCode(HttpStatus.NO_CONTENT)
  supprimerDepartement(@Param("id") id: string) {
    return this.structure.supprimerDepartement(id);
  }

  // CU49 : ajouter un élément de la structure académique.
  @Post("classes")
  creerClasse(@Body() dto: CreerClasseDto) {
    return this.structure.creerClasse(dto);
  }
  // CU50 : modifier un élément de la structure académique.
  @Patch("classes/:id")
  modifierClasse(@Param("id") id: string, @Body() dto: ModifierClasseDto) {
    return this.structure.modifierClasse(id, dto);
  }
  // CU51 : supprimer un élément de la structure académique.
  @Delete("classes/:id")
  @HttpCode(HttpStatus.NO_CONTENT)
  supprimerClasse(@Param("id") id: string) {
    return this.structure.supprimerClasse(id);
  }

  // CU49 : ajouter un élément de la structure académique.
  @Post("ues")
  creerUe(@Body() dto: CreerUeDto) {
    return this.structure.creerUe(dto);
  }
  // CU50 : modifier un élément de la structure académique.
  @Patch("ues/:id")
  modifierUe(@Param("id") id: string, @Body() dto: ModifierUeDto) {
    return this.structure.modifierUe(id, dto);
  }
  // CU51 : supprimer un élément de la structure académique.
  @Delete("ues/:id")
  @HttpCode(HttpStatus.NO_CONTENT)
  supprimerUe(@Param("id") id: string) {
    return this.structure.supprimerUe(id);
  }

  // CU49 : ajouter un élément de la structure académique.
  @Post("chapitres")
  creerChapitre(@Body() dto: CreerChapitreDto) {
    return this.structure.creerChapitre(dto);
  }
  // CU50 : modifier un élément de la structure académique.
  @Patch("chapitres/:id")
  modifierChapitre(@Param("id") id: string, @Body() dto: ModifierChapitreDto) {
    return this.structure.modifierChapitre(id, dto);
  }
  // CU49 : ajouter un élément de la structure académique.
  @Post("chapitres/:id/deplacement")
  @HttpCode(HttpStatus.OK)
  deplacerChapitre(@Param("id") id: string, @Body() dto: DeplacerChapitreDto) {
    return this.structure.deplacerChapitre(id, dto.ordre);
  }
  // CU51 : supprimer un élément de la structure académique.
  @Delete("chapitres/:id")
  @HttpCode(HttpStatus.NO_CONTENT)
  supprimerChapitre(@Param("id") id: string) {
    return this.structure.supprimerChapitre(id);
  }

  // CU49 : ajouter un élément de la structure académique.
  @Post("salles")
  creerSalle(@Body() dto: CreerSalleDto) {
    return this.structure.creerSalle(dto);
  }
  // CU50 : modifier un élément de la structure académique.
  @Patch("salles/:id")
  modifierSalle(@Param("id") id: string, @Body() dto: ModifierSalleDto) {
    return this.structure.modifierSalle(id, dto);
  }
  // CU51 : supprimer un élément de la structure académique.
  @Delete("salles/:id")
  @HttpCode(HttpStatus.NO_CONTENT)
  supprimerSalle(@Param("id") id: string) {
    return this.structure.supprimerSalle(id);
  }

  // CU49 : ajouter un élément de la structure académique.
  @Post("annees")
  creerAnnee(@Body() dto: CreerAnneeDto) {
    return this.structure.creerAnnee(dto);
  }
  // CU50 : modifier un élément de la structure académique.
  @Patch("annees/:id")
  modifierAnnee(@Param("id") id: string, @Body() dto: ModifierAnneeDto) {
    return this.structure.modifierAnnee(id, dto);
  }
  // CU51 : supprimer un élément de la structure académique.
  @Delete("annees/:id")
  @HttpCode(HttpStatus.NO_CONTENT)
  supprimerAnnee(@Param("id") id: string) {
    return this.structure.supprimerAnnee(id);
  }

  // CU49 : ajouter un élément de la structure académique.
  @Post("semestres")
  creerSemestre(@Body() dto: CreerSemestreDto) {
    return this.structure.creerSemestre(dto);
  }
  // CU50 : modifier un élément de la structure académique.
  @Patch("semestres/:id")
  modifierSemestre(@Param("id") id: string, @Body() dto: ModifierSemestreDto) {
    return this.structure.modifierSemestre(id, dto);
  }
  // CU51 : supprimer un élément de la structure académique.
  @Delete("semestres/:id")
  @HttpCode(HttpStatus.NO_CONTENT)
  supprimerSemestre(@Param("id") id: string) {
    return this.structure.supprimerSemestre(id);
  }
}
