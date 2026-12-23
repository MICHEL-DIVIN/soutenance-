import { Controller, Get, Query } from "@nestjs/common";
import { Roles } from "../auth/decorators/roles.decorator.js";
import { InvalideException } from "../common/exceptions/domain-exception.js";
import { ChargeService } from "./services/charge.service.js";

@Controller("enseignants/charge")
@Roles("direction")
export class ChargeController {
  constructor(private readonly charge: ChargeService) {}

  /** Période : `semestreAnneeId` (un semestre d'une année : sa parité), ou `anneeId` + `ordre` (1 = semestres impairs,
   * 2 = pairs) ; sans filtre, la période en cours. */
  @Get()
  obtenir(@Query("anneeId") anneeId?: string, @Query("ordre") ordre?: string, @Query("semestreAnneeId") semestreAnneeId?: string) {
    if (ordre !== undefined && ordre !== "1" && ordre !== "2") throw new InvalideException("La période est 1 (semestres impairs) ou 2 (semestres pairs).");
    return this.charge.obtenir({ anneeId, ordre: ordre ? (Number(ordre) as 1 | 2) : undefined, semestreAnneeId });
  }
}
