import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, Post, UploadedFile, UseInterceptors } from "@nestjs/common";
import { FileInterceptor } from "@nestjs/platform-express";
import { memoryStorage } from "multer";
import { Roles } from "../auth/decorators/roles.decorator.js";
import { CurrentUser } from "../auth/decorators/current-user.decorator.js";
import { PointageService } from "./services/pointage.service.js";
import { JustificatifsService } from "./services/justificatifs.service.js";
import { DecisionJustificatifDto, JustifierDto } from "./dto/justificatif.dto.js";
import { TAILLE_MAX_JUSTIFICATIF } from "./mime.js";
import { InvalideException } from "../common/exceptions/domain-exception.js";
import type { EtudiantEntity } from "../identity/entities/etudiant.entity.js";

@Controller("presences")
export class PresencesController {
  constructor(
    private readonly pointage: PointageService,
    private readonly justificatifs: JustificatifsService,
  ) {}

  @Roles("etudiant")
  @Get("moi")
  mesPresences(@CurrentUser() etudiant: EtudiantEntity) {
    return this.pointage.mesPresences(etudiant.id);
  }

  @Roles("etudiant")
  @Post(":id/justificatif")
  @UseInterceptors(FileInterceptor("fichier", { storage: memoryStorage(), limits: { fileSize: TAILLE_MAX_JUSTIFICATIF } }))
  justifier(@Param("id") id: string, @CurrentUser() etudiant: EtudiantEntity, @Body() dto: JustifierDto, @UploadedFile() fichier?: Express.Multer.File) {
    if (!fichier) throw new InvalideException("Fichier justificatif manquant.");
    return this.justificatifs.justifier(id, etudiant.id, dto.motif, { buffer: fichier.buffer, mimetype: fichier.mimetype, size: fichier.size });
  }

  @Roles("etudiant")
  @Delete(":id/justificatif")
  @HttpCode(HttpStatus.NO_CONTENT)
  retirerJustificatif(@Param("id") id: string, @CurrentUser() etudiant: EtudiantEntity) {
    return this.justificatifs.retirer(id, etudiant.id);
  }

  @Roles("scolarite")
  @Post(":id/decision")
  @HttpCode(HttpStatus.OK)
  decider(@Param("id") id: string, @Body() dto: DecisionJustificatifDto) {
    return this.justificatifs.decider(id, dto.decision);
  }
}
