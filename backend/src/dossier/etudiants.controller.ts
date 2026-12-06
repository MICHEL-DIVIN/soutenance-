import { Body, Controller, Delete, Get, Header, HttpCode, HttpStatus, Param, Patch, Post, Query, Res, UploadedFile, UseInterceptors } from "@nestjs/common";
import { FileInterceptor } from "@nestjs/platform-express";
import { memoryStorage } from "multer";
import type { Response } from "express";
import { TAILLE_MAX_PHOTO } from "./services/etudiants.service.js";
import { Throttle } from "@nestjs/throttler";
import { Roles } from "../auth/decorators/roles.decorator.js";
import { periodeFiltre } from "../common/validation/decorateurs.js";
import { EtudiantsService } from "./services/etudiants.service.js";
import { AjouterParentDto, InscrireEtudiantDto, MessageParentDto, ModifierEtudiantDto, ModifierParentDto, RenseignerTelephoneDto } from "./dto/etudiant.dto.js";

/** CU9 (comptes étudiants, parents) / CU31 (dossier d'assiduité) - scolarité uniquement. */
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

  /** Envoi libre, hors notifications automatiques - throttlé pour rester un usage ponctuel, pas un canal de masse. */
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

  /** Photo d'identité de la fiche : déposée, lue et retirée par la Scolarité seule (rôle de la classe). */
  @Post(":id/photo")
  @UseInterceptors(FileInterceptor("photo", { storage: memoryStorage(), limits: { fileSize: TAILLE_MAX_PHOTO, files: 1 } }))
  deposerPhoto(@Param("id") id: string, @UploadedFile() photo?: Express.Multer.File) {
    return this.etudiants.deposerPhoto(id, photo);
  }

  @Get(":id/photo")
  @Header("X-Content-Type-Options", "nosniff")
  @Header("Cache-Control", "private, no-store")
  async lirePhoto(@Param("id") id: string, @Res() reponse: Response) {
    const fichier = await this.etudiants.lirePhoto(id);
    // helmet impose `same-origin` : la balise <img> de la fiche ne pourrait plus afficher la photo quand le site et
    // l'API diffèrent par le port (développement) - `same-site` l'autorise, les sites tiers restent bloqués.
    reponse.setHeader("Cross-Origin-Resource-Policy", "same-site");
    reponse.setHeader("Content-Type", fichier.contentType);
    reponse.send(fichier.contenu);
  }

  @Delete(":id/photo")
  @HttpCode(HttpStatus.NO_CONTENT)
  retirerPhoto(@Param("id") id: string) {
    return this.etudiants.retirerPhoto(id);
  }

  @Get(":id/assiduite")
  assiduite(@Param("id") id: string, @Query("anneeId") anneeId?: string, @Query("du") du?: string, @Query("au") au?: string) {
    ({ du, au } = periodeFiltre(du, au));
    return this.etudiants.assiduite(id, { anneeId, du, au });
  }
}
