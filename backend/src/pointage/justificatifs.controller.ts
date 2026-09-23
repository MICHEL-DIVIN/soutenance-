import { Controller, Get, Header, Param, Query, Req, Res } from "@nestjs/common";
import type { Response } from "express";
import { Roles } from "../auth/decorators/roles.decorator.js";
import { JustificatifsService } from "./services/justificatifs.service.js";
import type { RequeteAuthentifiee } from "../auth/types.js";

/** CU14, lecture — scolarité uniquement. */
@Controller("justificatifs")
@Roles("scolarite")
export class JustificatifsController {
  constructor(private readonly justificatifs: JustificatifsService) {}

  @Get()
  lister(@Query("statut") statut?: "en_attente" | "valide" | "refuse" | "tous") {
    return this.justificatifs.lister(statut);
  }
}

/** Fichier protégé : accessible à la scolarité, ou à l'étudiant propriétaire de sa propre pièce — le contrôle
 * fin (pas un simple rôle) vit dans `JustificatifsService.lireFichier`. */
@Controller("fichiers/justificatifs")
export class FichiersController {
  constructor(private readonly justificatifs: JustificatifsService) {}

  @Get(":id")
  @Header("X-Content-Type-Options", "nosniff")
  @Header("Cache-Control", "private, no-store")
  async telecharger(@Param("id") id: string, @Req() requete: RequeteAuthentifiee, @Res() reponse: Response) {
    const roles = requete.roles ?? [];
    const fichier = await this.justificatifs.lireFichier(id, { id: requete.utilisateur?.id ?? "", estScolarite: roles.includes("scolarite") });
    reponse.setHeader("Content-Type", fichier.contentType);
    reponse.send(fichier.contenu);
  }
}
