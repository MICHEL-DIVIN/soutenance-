import { periodeFiltre } from "../common/validation/decorateurs.js";
import { Controller, Get, HttpCode, HttpStatus, Param, Post, Query, Req } from "@nestjs/common";
import { Roles } from "../auth/decorators/roles.decorator.js";
import { Journaliser } from "../systeme/journaliser.js";
import { SeancesService } from "./services/seances.service.js";
import type { RequeteAuthentifiee } from "../auth/types.js";
import { lirePerimetre } from "./perimetre.js";

/** CU4, CU8, CU13 (lecture + actions de gestion) - la visibilité par rôle (étudiant : sa classe ;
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
    @Query("classeAnneeId") classeAnneeId?: string,
  ) {
    ({ du, au } = periodeFiltre(du, au));
    return this.seances.lister(
      { semestreId, enseignantId, classeId, classeAnneeId, ueId, statut, du, au },
      { roles: requete.roles ?? [], utilisateurId: requete.utilisateur?.id, perimetre: lirePerimetre(perimetre) },
    );
  }

  @Get(":id")
  obtenir(@Param("id") id: string, @Req() requete: RequeteAuthentifiee) {
    return this.seances.obtenirVue(id, { roles: requete.roles ?? [], utilisateurId: requete.utilisateur?.id });
  }

  @Roles("direction")
  @Post(":id/annulation")
  @Journaliser({ action: "seance_annulee", cible: (c) => c.decrire.seance(c.params.id) })
  @HttpCode(HttpStatus.OK)
  annuler(@Param("id") id: string) {
    return this.seances.annuler(id);
  }
}
