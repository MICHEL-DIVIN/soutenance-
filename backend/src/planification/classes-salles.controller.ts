import { Body, Controller, Delete, HttpCode, HttpStatus, Param, Patch, Post } from "@nestjs/common";
import { Roles } from "../auth/decorators/roles.decorator.js";
import { StructureService } from "./services/structure.service.js";
import { CreerClasseAnneeDto, CreerClasseDto, ModifierClasseAnneeDto, ModifierClasseDto } from "./dto/classe.dto.js";
import { CreerSalleDto, ModifierSalleDto } from "./dto/salle.dto.js";
import { Journaliser } from "../systeme/journaliser.js";

/**
 * Pour les classes du catalogue, les classes d'une année (salle, effectif) et les salles : c'est la division de la scolarité et des examens qui les crée, les
 * modifie et les supprime (RG14) ; la division des affaires pédagogiques les consulte (GET /referentiel) et les
 * utilise pour l'emploi du temps. Chaque action est inscrite au journal.
 */
@Roles("scolarite")
@Controller()
export class ClassesSallesController {
  constructor(private readonly structure: StructureService) {}

  @Post("classes")
  @Journaliser({ action: "classe_ajoutee", cible: (c) => c.decrire.nom("classes", c.decrire.idDe(c.resultat)) })
  creerClasse(@Body() dto: CreerClasseDto) {
    return this.structure.creerClasse(dto);
  }

  @Patch("classes/:id")
  @Journaliser({ action: "classe_modifiee", cible: (c) => c.decrire.nom("classes", c.params.id) })
  modifierClasse(@Param("id") id: string, @Body() dto: ModifierClasseDto) {
    return this.structure.modifierClasse(id, dto);
  }

  @Delete("classes/:id")
  @HttpCode(HttpStatus.NO_CONTENT)
  @Journaliser({ action: "classe_supprimee", avant: (c) => c.decrire.nom("classes", c.params.id) })
  supprimerClasse(@Param("id") id: string) {
    return this.structure.supprimerClasse(id);
  }

  @Post("classes-annees")
  @Journaliser({ action: "classe_ajoutee", cible: (c) => c.decrire.nom("classes_annees", c.decrire.idDe(c.resultat)) })
  creerClasseAnnee(@Body() dto: CreerClasseAnneeDto) {
    return this.structure.creerClasseAnnee(dto);
  }

  @Patch("classes-annees/:id")
  @Journaliser({ action: "classe_modifiee", cible: (c) => c.decrire.nom("classes_annees", c.params.id) })
  modifierClasseAnnee(@Param("id") id: string, @Body() dto: ModifierClasseAnneeDto) {
    return this.structure.modifierClasseAnnee(id, dto);
  }

  @Delete("classes-annees/:id")
  @HttpCode(HttpStatus.NO_CONTENT)
  @Journaliser({ action: "classe_supprimee", avant: (c) => c.decrire.nom("classes_annees", c.params.id) })
  supprimerClasseAnnee(@Param("id") id: string) {
    return this.structure.supprimerClasseAnnee(id);
  }

  @Post("salles")
  @Journaliser({ action: "salle_ajoutee", cible: (c) => c.decrire.nom("salles", c.decrire.idDe(c.resultat)) })
  creerSalle(@Body() dto: CreerSalleDto) {
    return this.structure.creerSalle(dto);
  }

  @Patch("salles/:id")
  @Journaliser({ action: "salle_modifiee", cible: (c) => c.decrire.nom("salles", c.params.id) })
  modifierSalle(@Param("id") id: string, @Body() dto: ModifierSalleDto) {
    return this.structure.modifierSalle(id, dto);
  }

  @Delete("salles/:id")
  @HttpCode(HttpStatus.NO_CONTENT)
  @Journaliser({ action: "salle_supprimee", avant: (c) => c.decrire.nom("salles", c.params.id) })
  supprimerSalle(@Param("id") id: string) {
    return this.structure.supprimerSalle(id);
  }
}
