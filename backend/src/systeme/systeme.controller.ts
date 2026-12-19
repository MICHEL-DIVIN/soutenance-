import { Body, Controller, Get, HttpCode, HttpStatus, Param, Patch, Post, Query, Res, StreamableFile } from "@nestjs/common";
import type { Response } from "express";
import { Roles } from "../auth/decorators/roles.decorator.js";
import { CurrentUser } from "../auth/decorators/current-user.decorator.js";
import type { UtilisateurEntity } from "../identity/entities/utilisateur.entity.js";
import { JournalService } from "./journal.service.js";
import { ParametresService } from "./parametres.service.js";
import { SystemeService } from "./systeme.service.js";
import { ModifierParametresDto } from "./dto/systeme.dto.js";

/** Administrateur uniquement : la gestion du système (CU44 à CU48), jamais les données pédagogiques. */
@Roles("administrateur")
@Controller("administration")
export class SystemeController {
  constructor(
    private readonly journal: JournalService,
    private readonly parametres: ParametresService,
    private readonly systeme: SystemeService,
  ) {}

  /** CU44 : consulter le journal des actions. Lecture seule : aucune route ne le modifie (RG41). */
  @Get("journal")
  lireJournal(@Query("action") action?: string, @Query("recherche") recherche?: string, @Query("du") du?: string, @Query("au") au?: string) {
    return this.journal.lister({ action, recherche, du: dateOuRien(du), au: dateOuRien(au) });
  }

  /** CU45 : modifier les paramètres de la plateforme. */
  @Get("parametres")
  lireParametres() {
    return this.parametres.vue();
  }

  @Patch("parametres")
  modifierParametres(@Body() corps: ModifierParametresDto, @CurrentUser() auteur: UtilisateurEntity) {
    return this.parametres.modifier(corps, auteur);
  }

  /** CU47 : surveiller la plateforme. */
  @Get("surveillance")
  surveiller() {
    return this.systeme.surveillance();
  }

  @Post("sms/relance")
  @HttpCode(HttpStatus.OK)
  relancerSms(@CurrentUser() auteur: UtilisateurEntity) {
    return this.systeme.relancerSms(auteur);
  }

  /** CU48 : sauvegarder les données et archiver une année terminée. */
  @Get("sauvegarde")
  async sauvegarder(@CurrentUser() auteur: UtilisateurEntity, @Res({ passthrough: true }) reponse: Response) {
    const { nomFichier, contenu } = await this.systeme.sauvegarde(auteur);
    reponse.setHeader("Content-Type", "application/json; charset=utf-8");
    reponse.setHeader("Content-Disposition", `attachment; filename="${nomFichier}"`);
    reponse.setHeader("Cache-Control", "no-store");
    return new StreamableFile(Buffer.from(contenu, "utf-8"));
  }

  /** RG45 : les sauvegardes automatiques quotidiennes conservées, et le téléchargement de l'une d'elles. */
  @Get("sauvegardes")
  sauvegardesAutomatiques() {
    return this.systeme.sauvegardesAutomatiques();
  }

  @Get("sauvegardes/:date")
  async telechargerSauvegardeAutomatique(@Param("date") date: string, @CurrentUser() auteur: UtilisateurEntity, @Res({ passthrough: true }) reponse: Response) {
    const { nomFichier, contenu } = await this.systeme.telechargerSauvegardeAutomatique(date, auteur);
    reponse.setHeader("Content-Type", "application/json; charset=utf-8");
    reponse.setHeader("Content-Disposition", `attachment; filename="${nomFichier}"`);
    reponse.setHeader("Cache-Control", "no-store");
    return new StreamableFile(contenu);
  }

  @Get("annees")
  annees() {
    return this.systeme.annees();
  }

  @Post("annees/:id/archivage")
  @HttpCode(HttpStatus.OK)
  archiver(@Param("id") id: string, @CurrentUser() auteur: UtilisateurEntity) {
    return this.systeme.archiver(id, auteur);
  }
}

function dateOuRien(v?: string): string | undefined {
  return v && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : undefined;
}
