import { periodeFiltre } from "../common/validation/decorateurs.js";
import { Body, Controller, Get, HttpCode, HttpStatus, Param, Post, Query, Req } from "@nestjs/common";
import { Roles } from "../auth/decorators/roles.decorator.js";
import { SeancesService } from "./services/seances.service.js";
import { AffecterRemplacantDto, ChangerSalleDto, ReporterSeanceDto } from "./dto/seance-actions.dto.js";
import type { RequeteAuthentifiee } from "../auth/types.js";
import { lirePerimetre } from "./perimetre.js";

/** CU11/12/13/20/23/28 (lecture + actions de gestion) - la visibilité par rôle (étudiant : sa classe ;
 * enseignant : ses propres séances, sauf rôle administratif cumulé avec `perimetre=etablissement`) vit dans
 * `SeancesService`. */
@Controller("seances")
export class SeancesController {
  constructor(private readonly seances: SeancesService) {}

  @Get()
  lister(
    @Req() requete: RequeteAuthentifiee,
    @Query("semestreId") semestreId?: string,
    @Query("enseignantId") enseignantId?: string,
    @Query("classeId") classeId?: string,
    @Query("ueId") ueId?: string,
    @Query("statut") statut?: string,
    @Query("du") du?: string,
    @Query("au") au?: string,
    @Query("perimetre") perimetre?: string,
  ) {
    ({ du, au } = periodeFiltre(du, au));
    return this.seances.lister(
      { semestreId, enseignantId, classeId, ueId, statut, du, au },
      { roles: requete.roles ?? [], utilisateurId: requete.utilisateur?.id, perimetre: lirePerimetre(perimetre) },
    );
  }

  @Get(":id")
  obtenir(@Param("id") id: string, @Req() requete: RequeteAuthentifiee) {
    return this.seances.obtenirVue(id, { roles: requete.roles ?? [], utilisateurId: requete.utilisateur?.id });
  }

  @Roles("direction")
  @Post(":id/annulation")
  @HttpCode(HttpStatus.OK)
  annuler(@Param("id") id: string) {
    return this.seances.annuler(id);
  }

  @Roles("direction")
  // CU52 : reporter une séance.
  @Post(":id/report")
  @HttpCode(HttpStatus.CREATED)
  reporter(@Param("id") id: string, @Body() dto: ReporterSeanceDto) {
    return this.seances.reporter(id, dto.date, dto.motif);
  }

  @Roles("direction")
  // CU53 : changer la salle d'une séance.
  @Post(":id/salle")
  @HttpCode(HttpStatus.OK)
  changerSalle(@Param("id") id: string, @Body() dto: ChangerSalleDto) {
    return this.seances.changerSalle(id, dto.salleId);
  }

  @Roles("direction")
  @Get(":id/remplacants")
  remplacants(@Param("id") id: string) {
    return this.seances.remplacantsPossibles(id);
  }

  @Roles("direction")
  @Post(":id/remplacant")
  @HttpCode(HttpStatus.OK)
  affecterRemplacant(@Param("id") id: string, @Body() dto: AffecterRemplacantDto) {
    return this.seances.affecterRemplacant(id, dto.enseignantId ?? null);
  }
}
