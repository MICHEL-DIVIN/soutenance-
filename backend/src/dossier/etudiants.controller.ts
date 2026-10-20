import { periodeFiltre } from "../common/validation/decorateurs.js";
import { Body, Controller, Get, Param, Patch, Post, Query } from "@nestjs/common";
import { Roles } from "../auth/decorators/roles.decorator.js";
import { EtudiantsService } from "./services/etudiants.service.js";
import { AjouterParentDto, InscrireEtudiantDto, RenseignerTelephoneDto } from "./dto/etudiant.dto.js";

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

  @Patch(":id/telephone")
  renseignerTelephone(@Param("id") id: string, @Body() dto: RenseignerTelephoneDto) {
    return this.etudiants.renseignerTelephone(id, dto.contact);
  }

  @Post(":id/parents")
  ajouterParent(@Param("id") id: string, @Body() dto: AjouterParentDto) {
    return this.etudiants.ajouterParent(id, dto);
  }

  @Get(":id/assiduite")
  assiduite(@Param("id") id: string, @Query("anneeId") anneeId?: string, @Query("du") du?: string, @Query("au") au?: string) {
    ({ du, au } = periodeFiltre(du, au));
    return this.etudiants.assiduite(id, { anneeId, du, au });
  }
}
