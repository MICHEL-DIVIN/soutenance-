import { Body, Controller, Get, Post, Query } from "@nestjs/common";
import { Roles } from "../auth/decorators/roles.decorator.js";
import { BureauService } from "./services/bureau.service.js";
import { CreerElectionDto } from "./dto/bureau.dto.js";

/** CU7 (sous-ensemble lecture/élection) - scolarité uniquement. */
@Roles("scolarite")
@Controller("bureaux")
export class BureauxController {
  constructor(private readonly bureau: BureauService) {}

  @Get()
  lister(@Query("classeId") classeId?: string, @Query("anneeId") anneeId?: string, @Query("classeAnneeId") classeAnneeId?: string) {
    return this.bureau.lister(classeId, anneeId, classeAnneeId);
  }

  @Post()
  creer(@Body() dto: CreerElectionDto) {
    return this.bureau.creerElection(dto);
  }
}
