import { Body, Controller, Delete, HttpCode, HttpStatus, Param, Patch, Post } from "@nestjs/common";
import { Roles } from "../auth/decorators/roles.decorator.js";
import { Journaliser } from "../systeme/journaliser.js";
import { StructureService } from "./services/structure.service.js";
import { PublicationService, type BilanPublication } from "./services/publication.service.js";
import { ModifierSemestreAnneeDto } from "./dto/annee-semestre.dto.js";

/** Semestres d'une année (`semestres_annees`) : dates et publication de l'emploi du temps - division des affaires
 * pédagogiques. L'ajout passe par `POST /annees/:id/semestres`. */
@Roles("direction")
@Controller("semestres-annees")
export class SemestresController {
  constructor(
    private readonly structure: StructureService,
    private readonly publication: PublicationService,
  ) {}

  /** Seules les dates changent (et plus du tout une fois le semestre publié). */
  @Patch(":id")
  modifier(@Param("id") id: string, @Body() dto: ModifierSemestreAnneeDto) {
    return this.structure.modifierSemestreAnnee(id, dto);
  }

  /** Refusé tant que des UE de l'année sont rattachées à ce semestre. */
  @Delete(":id")
  @HttpCode(HttpStatus.NO_CONTENT)
  supprimer(@Param("id") id: string) {
    return this.structure.supprimerSemestreAnnee(id);
  }

  /** Semestre.publier() : publie les créneaux du semestre et matérialise leurs séances. */
  @Post(":id/publication")
  @Journaliser({ action: "emploi_du_temps_publie", cible: (c) => (c.resultat as BilanPublication | undefined)?.libelle ?? c.params.id })
  @HttpCode(HttpStatus.OK)
  publier(@Param("id") id: string) {
    return this.publication.publier(id);
  }
}
