import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, Patch, Post, Query } from "@nestjs/common";
import { Throttle } from "@nestjs/throttler";
import { Roles } from "../auth/decorators/roles.decorator.js";
import { periodeFiltre } from "../common/validation/decorateurs.js";
import { EtudiantsService } from "./services/etudiants.service.js";
import { AjouterParentDto, InscrireEtudiantDto, MessageParentDto, ModifierEtudiantDto, ModifierParentDto, RenseignerTelephoneDto } from "./dto/etudiant.dto.js";

/** CU9 (comptes étudiants, parents) / CU31 (dossier d'assiduité) — scolarité uniquement. */
@Roles("scolarite")
@Controller("etudiants")
export class EtudiantsController {
  constructor(private readonly etudiants: EtudiantsService) {}

  @Get()
  lister(@Query("q") q?: string, @Query("classeId") classeId?: string) {
    return this.etudiants.lister(q, classeId);
  }

  @Post()
  inscrire(@Body() dto: InscrireEtudiantDto) {
    return this.etudiants.inscrireNouvelEtudiant(dto);
  }

  @Get(":id")
  dossier(@Param("id") id: string) {
    return this.etudiants.dossier(id);
  }

  @Patch(":id")
  modifier(@Param("id") id: string, @Body() dto: ModifierEtudiantDto) {
    return this.etudiants.modifierEtudiant(id, dto);
  }

  @Patch(":id/telephone")
  renseignerTelephone(@Param("id") id: string, @Body() dto: RenseignerTelephoneDto) {
    return this.etudiants.renseignerTelephone(id, dto.contact);
  }

  @Post(":id/parents")
  ajouterParent(@Param("id") id: string, @Body() dto: AjouterParentDto) {
    return this.etudiants.ajouterParent(id, dto);
  }

  @Patch(":id/parents/:parentId")
  modifierParent(@Param("id") id: string, @Param("parentId") parentId: string, @Body() dto: ModifierParentDto) {
    return this.etudiants.modifierParent(id, parentId, dto);
  }

  @Delete(":id/parents/:parentId")
  @HttpCode(HttpStatus.NO_CONTENT)
  retirerParent(@Param("id") id: string, @Param("parentId") parentId: string) {
    return this.etudiants.retirerParent(id, parentId);
  }

  /** Envoi libre, hors notifications automatiques — throttlé pour rester un usage ponctuel, pas un canal de masse. */
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @Post(":id/parents/:parentId/message")
  envoyerMessage(@Param("id") id: string, @Param("parentId") parentId: string, @Body() dto: MessageParentDto) {
    return this.etudiants.envoyerMessageParent(id, parentId, dto.message);
  }

  @Delete(":id/messages/:envoiId")
  @HttpCode(HttpStatus.NO_CONTENT)
  annulerMessage(@Param("id") id: string, @Param("envoiId") envoiId: string) {
    return this.etudiants.annulerMessage(id, envoiId);
  }

  @Get(":id/assiduite")
  assiduite(@Param("id") id: string, @Query("anneeId") anneeId?: string, @Query("du") du?: string, @Query("au") au?: string) {
    ({ du, au } = periodeFiltre(du, au));
    return this.etudiants.assiduite(id, { anneeId, du, au });
  }
}
