import { Body, Controller, Delete, HttpCode, HttpStatus, Param, Patch, Post } from "@nestjs/common";
import { Roles } from "../auth/decorators/roles.decorator.js";
import { StructureService } from "./services/structure.service.js";
import { CreerCycleDto, CreerFiliereDto, CreerParcoursDto, CreerSemestreDto, ModifierCycleDto, ModifierFiliereDto, ModifierParcoursDto, ModifierSemestreDto } from "./dto/structure-lmd.dto.js";
import { CreerUeDto, ModifierUeDto } from "./dto/ue.dto.js";
import { CreerUeAnneeDto, CreerUniteDto, ModifierUeAnneeDto, ModifierUniteDto } from "./dto/unite.dto.js";
import { Journaliser } from "../systeme/journaliser.js";
import { CreerAnneeDto, ModifierAnneeDto, SemestreAnneeDto } from "./dto/annee-semestre.dto.js";

/** Consulter la structure académique ; y ajouter, modifier ou supprimer un élément. Réservé à la division des
 * affaires pédagogiques (cycles, filières, parcours, semestres du catalogue, UE, ECUE, années, UE d'une année) ; les
 * classes, les classes d'une année et les salles relèvent de la division de la scolarité (`ClassesSallesController`,
 * RG14). Les niveaux sont en lecture seule (GET /referentiel). Les semestres d'une année : `SemestresController`. */
@Roles("direction")
@Controller()
export class StructureController {
  constructor(private readonly structure: StructureService) {}

  // Cycles (Licence, Master).
  @Post("cycles")
  creerCycle(@Body() dto: CreerCycleDto) {
    return this.structure.creerCycle(dto);
  }
  @Patch("cycles/:id")
  modifierCycle(@Param("id") id: string, @Body() dto: ModifierCycleDto) {
    return this.structure.modifierCycle(id, dto);
  }
  @Delete("cycles/:id")
  @HttpCode(HttpStatus.NO_CONTENT)
  supprimerCycle(@Param("id") id: string) {
    return this.structure.supprimerCycle(id);
  }

  // Filières d'un cycle.
  @Post("filieres")
  creerFiliere(@Body() dto: CreerFiliereDto) {
    return this.structure.creerFiliere(dto);
  }
  @Patch("filieres/:id")
  modifierFiliere(@Param("id") id: string, @Body() dto: ModifierFiliereDto) {
    return this.structure.modifierFiliere(id, dto);
  }
  @Delete("filieres/:id")
  @HttpCode(HttpStatus.NO_CONTENT)
  supprimerFiliere(@Param("id") id: string) {
    return this.structure.supprimerFiliere(id);
  }

  // Parcours d'une filière (cycle facultatif).
  @Post("parcours")
  creerParcours(@Body() dto: CreerParcoursDto) {
    return this.structure.creerParcours(dto);
  }
  @Patch("parcours/:id")
  modifierParcours(@Param("id") id: string, @Body() dto: ModifierParcoursDto) {
    return this.structure.modifierParcours(id, dto);
  }
  @Delete("parcours/:id")
  @HttpCode(HttpStatus.NO_CONTENT)
  supprimerParcours(@Param("id") id: string) {
    return this.structure.supprimerParcours(id);
  }

  // Semestres du catalogue (filière, cycle, niveau ; parcours facultatif).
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

  // UE d'une année (`ues_annees`) : ouvrir une UE du catalogue pour une année, ses crédits de l'année.
  @Post("unites-annees")
  creerUeAnnee(@Body() dto: CreerUeAnneeDto) {
    return this.structure.creerUeAnnee(dto);
  }
  @Patch("unites-annees/:id")
  modifierUeAnnee(@Param("id") id: string, @Body() dto: ModifierUeAnneeDto) {
    return this.structure.modifierUeAnnee(id, dto);
  }
  @Delete("unites-annees/:id")
  @HttpCode(HttpStatus.NO_CONTENT)
  supprimerUeAnnee(@Param("id") id: string) {
    return this.structure.supprimerUeAnnee(id);
  }

  // Ajouter une UE du catalogue, rattachée à un seul semestre (RG3).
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

  // Ajouter un ECUE (table technique `ues`) dans une UE.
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

  // Années académiques, avec leurs semestres datés (`semestres: [{ semestreId, dateDebut, dateFin }]`).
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
  // Ajouter un semestre du catalogue à une année, avec ses dates.
  @Post("annees/:id/semestres")
  ajouterSemestreAnnee(@Param("id") id: string, @Body() dto: SemestreAnneeDto) {
    return this.structure.ajouterSemestreAnnee(id, dto);
  }
}
