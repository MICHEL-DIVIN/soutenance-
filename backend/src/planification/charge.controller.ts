import { Controller, Get, Query } from "@nestjs/common";
import { Roles } from "../auth/decorators/roles.decorator.js";
import { InvalideException } from "../common/exceptions/domain-exception.js";
import { ChargeService } from "./services/charge.service.js";

@Controller("enseignants/charge")
@Roles("direction")
export class ChargeController {
  constructor(private readonly charge: ChargeService) {}

  @Get()
  obtenir(
    @Query("anneeId") anneeId?: string,
    @Query("ordre") ordre?: string,
    @Query("semestreId") semestreId?: string,
    @Query("departementId") departementId?: string,
  ) {
    if (ordre !== undefined && ordre !== "1" && ordre !== "2") throw new InvalideException("La période est 1 ou 2.");
    return this.charge.obtenir({ anneeId, ordre: ordre ? (Number(ordre) as 1 | 2) : undefined, semestreId, departementId });
  }
}
