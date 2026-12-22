import { Body, Controller, HttpCode, HttpStatus, Post, UploadedFile, UseInterceptors } from "@nestjs/common";
import { FileInterceptor } from "@nestjs/platform-express";
import { memoryStorage } from "multer";
import { IsOptional, IsString } from "class-validator";
import { Roles } from "../auth/decorators/roles.decorator.js";
import { Journaliser } from "../systeme/journaliser.js";
import { InvalideException } from "../common/exceptions/domain-exception.js";
import { ImportInscriptionsService } from "./services/import-inscriptions.service.js";

/** 2 000 lignes d'une centaine d'octets tiennent largement dans 1 Mo. */
const TAILLE_MAX_LISTE = 1024 * 1024;

class ImportDto {
  @IsOptional()
  @IsString()
  anneeId?: string;

  /** Classe de la liste quand le fichier n'a pas de colonne « classe » (les listes de la Scolarité : une par classe). */
  @IsOptional()
  @IsString()
  classeId?: string;
}

const fichierCsv = FileInterceptor("fichier", { storage: memoryStorage(), limits: { fileSize: TAILLE_MAX_LISTE, files: 1 } });

function contenu(fichier?: Express.Multer.File): Buffer {
  if (!fichier || fichier.size === 0) throw new InvalideException("Fichier CSV manquant.");
  if (!/\.(csv|txt)$/i.test(fichier.originalname)) throw new InvalideException("Le fichier doit être un CSV (dans Excel : Enregistrer sous > CSV).");
  return fichier.buffer;
}

/** Importer la liste des inscriptions de la secrétaire. Scolarité uniquement. */
@Roles("scolarite")
@Controller("inscriptions/import")
export class ImportInscriptionsController {
  constructor(private readonly imports: ImportInscriptionsService) {}

  /** N'écrit rien : verdict de chaque ligne. */
  @Post("apercu")
  @HttpCode(HttpStatus.OK)
  @UseInterceptors(fichierCsv)
  apercu(@Body() dto: ImportDto, @UploadedFile() fichier?: Express.Multer.File) {
    return this.imports.apercu(contenu(fichier), dto.anneeId || undefined, dto.classeId || undefined);
  }

  @Post()
  @HttpCode(HttpStatus.OK)
  @UseInterceptors(fichierCsv)
  @Journaliser({
    action: "inscriptions_importees",
    cible: async (c) => {
      const r = c.resultat as { annee?: { libelle?: string } } | undefined;
      const classe = c.body.classeId ? await c.decrire.nom("classes", String(c.body.classeId)) : null;
      return [r?.annee?.libelle, classe].filter(Boolean).join(", ") || null;
    },
    details: (c) => {
      const t = (c.resultat as { totaux?: Record<string, number> } | undefined)?.totaux;
      return t ? `${t.creation} créations, ${t.reinscription} réinscriptions, ${t.deja_inscrit} déjà inscrits, ${t.doublon} doublons, ${t.rejet} rejets` : null;
    },
  })
  importer(@Body() dto: ImportDto, @UploadedFile() fichier?: Express.Multer.File) {
    return this.imports.importer(contenu(fichier), dto.anneeId || undefined, dto.classeId || undefined);
  }
}
