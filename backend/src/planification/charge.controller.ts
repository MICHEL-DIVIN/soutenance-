import { Controller, Get, Query } from "@nestjs/common";
import { Roles } from "../auth/decorators/roles.decorator.js";
import { ChargeService } from "./services/charge.service.js";

@Controller("enseignants/charge")
@Roles("direction")
export class ChargeController {
  constructor(private readonly charge: ChargeService) {}

  @Get()
  obtenir(@Query("semestreId") semestreId?: string, @Query("departementId") departementId?: string) {
    return this.charge.obtenir({ semestreId, departementId });
  }
}
