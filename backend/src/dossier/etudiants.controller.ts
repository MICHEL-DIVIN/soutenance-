import { Body, Controller, Get, Param, Post, Query } from "@nestjs/common";
import { Roles } from "../auth/decorators/roles.decorator.js";
import { EtudiantsService } from "./services/etudiants.service.js";
import { AjouterParentDto, InscrireEtudiantDto } from "./dto/etudiant.dto.js";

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

  @Post(":id/parents")
  ajouterParent(@Param("id") id: string, @Body() dto: AjouterParentDto) {
    return this.etudiants.ajouterParent(id, dto);
  }

  @Get(":id/assiduite")
  assiduite(@Param("id") id: string, @Query("anneeId") anneeId?: string, @Query("du") du?: string, @Query("au") au?: string) {
    return this.etudiants.assiduite(id, { anneeId, du, au });
  }
}
