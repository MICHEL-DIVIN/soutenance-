import { Controller, HttpCode, HttpStatus, Param, Post } from "@nestjs/common";
import { Roles } from "../auth/decorators/roles.decorator.js";
import { SeancesService } from "./services/seances.service.js";

@Controller("semestres")
export class SemestresController {
  constructor(private readonly seances: SeancesService) {}

  /** CU11 : publie le semestre et matérialise les séances de tous ses créneaux. */
  @Roles("direction")
  @Post(":id/publication")
  @HttpCode(HttpStatus.OK)
  publier(@Param("id") id: string) {
    return this.seances.publierSemestre(id);
  }
}
