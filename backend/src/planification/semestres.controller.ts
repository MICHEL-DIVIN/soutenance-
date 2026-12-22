import { Controller, HttpCode, HttpStatus, Param, Post } from "@nestjs/common";
import { Roles } from "../auth/decorators/roles.decorator.js";
import { Journaliser } from "../systeme/journaliser.js";
import { SeancesService } from "./services/seances.service.js";

@Controller("semestres")
export class SemestresController {
  constructor(private readonly seances: SeancesService) {}

  /** Publie le semestre et matérialise les séances de tous ses créneaux. */
  @Roles("direction")
  @Post(":id/publication")
  @Journaliser({ action: "emploi_du_temps_publie", cible: (c) => c.decrire.nom("semestres", c.params.id) })
  @HttpCode(HttpStatus.OK)
  publier(@Param("id") id: string) {
    return this.seances.publierSemestre(id);
  }
}
