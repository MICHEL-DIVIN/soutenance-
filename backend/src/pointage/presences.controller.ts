import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, Post, UploadedFiles, UseInterceptors } from "@nestjs/common";
import { FileFieldsInterceptor } from "@nestjs/platform-express";
import { memoryStorage } from "multer";
import { Roles } from "../auth/decorators/roles.decorator.js";
import { Journaliser } from "../systeme/journaliser.js";
import { CurrentUser } from "../auth/decorators/current-user.decorator.js";
import { PointageService } from "./services/pointage.service.js";
import { JustificatifsService } from "./services/justificatifs.service.js";
import { DecisionJustificatifDto, JustifierDto } from "./dto/justificatif.dto.js";
import { NB_MAX_PIECES, TAILLE_MAX_JUSTIFICATIF } from "./mime.js";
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
  // `fichiers` (jusqu'à NB_MAX_PIECES pièces) ; `fichier` (une seule) reste accepté pour les applications déjà installées.
  @UseInterceptors(
    FileFieldsInterceptor(
      [
        { name: "fichiers", maxCount: NB_MAX_PIECES },
        { name: "fichier", maxCount: 1 },
      ],
      { storage: memoryStorage(), limits: { fileSize: TAILLE_MAX_JUSTIFICATIF, files: NB_MAX_PIECES } },
    ),
  )
  justifier(
    @Param("id") id: string,
    @CurrentUser() etudiant: EtudiantEntity,
    @Body() dto: JustifierDto,
    @UploadedFiles() envoyes?: { fichiers?: Express.Multer.File[]; fichier?: Express.Multer.File[] },
  ) {
    const fichiers = [...(envoyes?.fichiers ?? []), ...(envoyes?.fichier ?? [])];
    if (fichiers.length === 0) throw new InvalideException("Fichier justificatif manquant.");
    return this.justificatifs.justifier(id, etudiant.id, dto.motif, fichiers.map((f) => ({ buffer: f.buffer, mimetype: f.mimetype, size: f.size })));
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
  @Journaliser({
    action: (c) => (c.body.decision === "valide" ? "justificatif_accepte" : "justificatif_refuse"),
    cible: (c) => c.decrire.presence(c.params.id),
    // Le motif d'un refus peut évoquer la santé : il reste chiffré dans la présence (et purgé après un an), jamais
    // recopié en clair dans le journal, qui ne s'efface pas.
    details: (c) => (typeof c.body.motif === "string" && c.body.motif.trim() ? "motif communiqué à l'étudiant" : null),
  })
  decider(@Param("id") id: string, @Body() dto: DecisionJustificatifDto) {
    return this.justificatifs.decider(id, dto.decision, dto.motif);
  }
}
