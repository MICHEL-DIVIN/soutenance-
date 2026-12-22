import { Body, Controller, Delete, HttpCode, HttpStatus, Param, Patch, Post } from "@nestjs/common";
import { Roles } from "../auth/decorators/roles.decorator.js";
import { StructureService } from "./services/structure.service.js";
import { CreerDepartementDto, ModifierDepartementDto } from "./dto/departement.dto.js";
import { CreerUeDto, ModifierUeDto } from "./dto/ue.dto.js";
import { CreerUniteDto, ModifierUniteDto } from "./dto/unite.dto.js";
import { Journaliser } from "../systeme/journaliser.js";
import { CreerChapitreDto, DeplacerChapitreDto, ModifierChapitreDto } from "./dto/chapitre.dto.js";
import { CreerAnneeDto, ModifierAnneeDto, CreerSemestreDto, ModifierSemestreDto } from "./dto/annee-semestre.dto.js";

/** Consulter la structure académique ; y ajouter, modifier ou supprimer un élément. Réservé au service des
 * affaires pédagogiques (départements, UE, ECUE, chapitres, années, semestres) ; les classes et les salles relèvent du service de la
 * scolarité et des examens (`ClassesSallesController`, RG14). */
@Roles("direction")
@Controller()
export class StructureController {
  constructor(private readonly structure: StructureService) {}

  // Ajouter un élément de la structure académique.
  @Post("departements")
  creerDepartement(@Body() dto: CreerDepartementDto) {
    return this.structure.creerDepartement(dto);
  }
  // Modifier un élément de la structure académique.
  @Patch("departements/:id")
  modifierDepartement(@Param("id") id: string, @Body() dto: ModifierDepartementDto) {
    return this.structure.modifierDepartement(id, dto);
  }
  // Supprimer un élément de la structure académique.
  @Delete("departements/:id")
  @HttpCode(HttpStatus.NO_CONTENT)
  supprimerDepartement(@Param("id") id: string) {
    return this.structure.supprimerDepartement(id);
  }

  // Ajouter une UE, qui regroupe des ECUE (RG3).
  @Post("unites")
  @Journaliser({ action: "ue_ajoutee", cible: (c) => c.decrire.nom("unites_enseignement", c.decrire.idDe(c.resultat)) })
  creerUnite(@Body() dto: CreerUniteDto) {
    return this.structure.creerUnite(dto);
  }
  // Modifier une UE.
  @Patch("unites/:id")
  @Journaliser({ action: "ue_modifiee", cible: (c) => c.decrire.nom("unites_enseignement", c.params.id) })
  modifierUnite(@Param("id") id: string, @Body() dto: ModifierUniteDto) {
    return this.structure.modifierUnite(id, dto);
  }
  // Supprimer une UE (refusé tant qu'elle regroupe des ECUE).
  @Delete("unites/:id")
  @HttpCode(HttpStatus.NO_CONTENT)
  @Journaliser({ action: "ue_supprimee", avant: (c) => c.decrire.nom("unites_enseignement", c.params.id) })
  supprimerUnite(@Param("id") id: string) {
    return this.structure.supprimerUnite(id);
  }

  // Ajouter un ECUE (table technique `ues`).
  @Post("ues")
  @Journaliser({ action: "ecue_ajoute", cible: (c) => c.decrire.nom("ues", c.decrire.idDe(c.resultat)) })
  creerUe(@Body() dto: CreerUeDto) {
    return this.structure.creerUe(dto);
  }
  // Modifier un ECUE.
  @Patch("ues/:id")
  @Journaliser({ action: "ecue_modifie", cible: (c) => c.decrire.nom("ues", c.params.id) })
  modifierUe(@Param("id") id: string, @Body() dto: ModifierUeDto) {
    return this.structure.modifierUe(id, dto);
  }
  // Supprimer un ECUE.
  @Delete("ues/:id")
  @HttpCode(HttpStatus.NO_CONTENT)
  @Journaliser({ action: "ecue_supprime", avant: (c) => c.decrire.nom("ues", c.params.id) })
  supprimerUe(@Param("id") id: string) {
    return this.structure.supprimerUe(id);
  }

  // Ajouter un élément de la structure académique.
  @Post("chapitres")
  creerChapitre(@Body() dto: CreerChapitreDto) {
    return this.structure.creerChapitre(dto);
  }
  // Modifier un élément de la structure académique.
  @Patch("chapitres/:id")
  modifierChapitre(@Param("id") id: string, @Body() dto: ModifierChapitreDto) {
    return this.structure.modifierChapitre(id, dto);
  }
  // Ajouter un élément de la structure académique.
  @Post("chapitres/:id/deplacement")
  @HttpCode(HttpStatus.OK)
  deplacerChapitre(@Param("id") id: string, @Body() dto: DeplacerChapitreDto) {
    return this.structure.deplacerChapitre(id, dto.ordre);
  }
  // Supprimer un élément de la structure académique.
  @Delete("chapitres/:id")
  @HttpCode(HttpStatus.NO_CONTENT)
  supprimerChapitre(@Param("id") id: string) {
    return this.structure.supprimerChapitre(id);
  }

  // Ajouter un élément de la structure académique.
  @Post("annees")
  creerAnnee(@Body() dto: CreerAnneeDto) {
    return this.structure.creerAnnee(dto);
  }
  // Modifier un élément de la structure académique.
  @Patch("annees/:id")
  modifierAnnee(@Param("id") id: string, @Body() dto: ModifierAnneeDto) {
    return this.structure.modifierAnnee(id, dto);
  }
  // Supprimer un élément de la structure académique.
  @Delete("annees/:id")
  @HttpCode(HttpStatus.NO_CONTENT)
  supprimerAnnee(@Param("id") id: string) {
    return this.structure.supprimerAnnee(id);
  }

  // Ajouter un élément de la structure académique.
  @Post("semestres")
  creerSemestre(@Body() dto: CreerSemestreDto) {
    return this.structure.creerSemestre(dto);
  }
  // Modifier un élément de la structure académique.
  @Patch("semestres/:id")
  modifierSemestre(@Param("id") id: string, @Body() dto: ModifierSemestreDto) {
    return this.structure.modifierSemestre(id, dto);
  }
  // Supprimer un élément de la structure académique.
  @Delete("semestres/:id")
  @HttpCode(HttpStatus.NO_CONTENT)
  supprimerSemestre(@Param("id") id: string) {
    return this.structure.supprimerSemestre(id);
  }
}
