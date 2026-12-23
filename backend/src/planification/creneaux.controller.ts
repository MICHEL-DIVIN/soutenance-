import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, Patch, Post, Query, Req } from "@nestjs/common";
import { Roles } from "../auth/decorators/roles.decorator.js";
import { Journaliser } from "../systeme/journaliser.js";
import { CreneauxService } from "./services/creneaux.service.js";
import { CreerCreneauDto, ModifierCreneauDto } from "./dto/creneau.dto.js";
import type { RequeteAuthentifiee } from "../auth/types.js";
import { lirePerimetre } from "./perimetre.js";

@Controller("creneaux")
export class CreneauxController {
  constructor(private readonly creneaux: CreneauxService) {}

  /** Filtres facultatifs : `semestreAnneeId` (un semestre d'une année), ou `anneeId` et/ou `semestreId` (catalogue,
   * « sem_S3 »), et `classeId`. */
  @Get()
  lister(
    @Req() requete: RequeteAuthentifiee,
    @Query("semestreAnneeId") semestreAnneeId?: string,
    @Query("anneeId") anneeId?: string,
    @Query("semestreId") semestreId?: string,
    @Query("classeId") classeId?: string,
    @Query("perimetre") perimetre?: string,
    @Query("classeAnneeId") classeAnneeId?: string,
  ) {
    return this.creneaux.lister({ semestreAnneeId, anneeId, semestreId, classeId, classeAnneeId }, { roles: requete.roles ?? [], utilisateurId: requete.utilisateur?.id, perimetre: lirePerimetre(perimetre) });
  }

  @Roles("direction")
  @Post()
  @Journaliser({ action: "creneau_ajoute", cible: (c) => c.decrire.creneau(c.decrire.idDe(c.resultat)) })
  creer(@Body() dto: CreerCreneauDto) {
    return this.creneaux.creer(dto);
  }

  @Roles("direction")
  @Patch(":id")
  @Journaliser({ action: "creneau_modifie", cible: (c) => c.decrire.creneau(c.params.id) })
  modifier(@Param("id") id: string, @Body() dto: ModifierCreneauDto) {
    return this.creneaux.modifier(id, dto);
  }

  @Roles("direction")
  @Delete(":id")
  @Journaliser({ action: "creneau_supprime", avant: (c) => c.decrire.creneau(c.params.id) })
  @HttpCode(HttpStatus.NO_CONTENT)
  supprimer(@Param("id") id: string) {
    return this.creneaux.supprimer(id);
  }
}
