import { Controller, Get } from "@nestjs/common";
import { ReferentielService } from "./services/referentiel.service.js";

@Controller("referentiel")
export class ReferentielController {
  constructor(private readonly referentiel: ReferentielService) {}

  @Get()
  obtenir() {
    return this.referentiel.obtenir();
  }
}
