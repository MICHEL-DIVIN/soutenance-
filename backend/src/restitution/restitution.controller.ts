import { periodeFiltre } from "../common/validation/decorateurs.js";
import { Controller, Get, Query, Req, Res } from "@nestjs/common";
import type { Response } from "express";
import { Roles } from "../auth/decorators/roles.decorator.js";
import { CurrentUser } from "../auth/decorators/current-user.decorator.js";
import { NotificationsService } from "./services/notifications.service.js";
import { TableauDeBordService } from "./services/tableau-de-bord.service.js";
import { AssiduiteService } from "./services/assiduite.service.js";
import { ExportService } from "./services/export.service.js";
import type { UtilisateurEntity } from "../identity/entities/utilisateur.entity.js";
import type { RequeteAuthentifiee } from "../auth/types.js";

@Controller()
export class RestitutionController {
  constructor(
    private readonly notifications: NotificationsService,
    private readonly tableauDeBord: TableauDeBordService,
    private readonly assiduite: AssiduiteService,
    private readonly export_: ExportService,
  ) {}

  @Get("notifications")
  mesNotifications(@CurrentUser() utilisateur: UtilisateurEntity, @Req() requete: RequeteAuthentifiee) {
    return this.notifications.pour(utilisateur.id, requete.roles ?? []);
  }

  @Roles("scolarite", "direction")
  @Get("tableau-de-bord")
  tableauDeBordVue(@Query("du") du?: string, @Query("au") au?: string, @Query("classeId") classeId?: string, @Query("ueId") ueId?: string) {
    ({ du, au } = periodeFiltre(du, au));
    return this.tableauDeBord.obtenir({ du, au, classeId, ueId });
  }

  @Roles("enseignant")
  @Get("assiduite-cours")
  assiduiteCours(@CurrentUser() enseignant: UtilisateurEntity, @Query("du") du?: string, @Query("au") au?: string, @Query("classeId") classeId?: string, @Query("ueId") ueId?: string) {
    ({ du, au } = periodeFiltre(du, au));
    return this.assiduite.assiduiteCours(enseignant.id, { du, au, classeId, ueId });
  }

  /**
   * CU29 : le contrôle de rôle par état vit dans `ExportService`, pas ici — un même endpoint sert 4 états
   * dont les rôles autorisés diffèrent (voir `ROLES_PAR_ETAT`). Le `Content-Type: text/csv` est posé ICI,
   * seulement en cas de succès — le poser via `@Header()` l'aurait appliqué aussi sur une réponse d'erreur,
   * empêchant le client de lire le JSON `{erreur, code}` du filtre global.
   */
  @Get("export")
  async exporter(
    @Query("etat") etat: string,
    @Query("ueId") ueId: string | undefined,
    @Query("classeId") classeId: string | undefined,
    @Query("du") du: string | undefined,
    @Query("au") au: string | undefined,
    @Query("departementId") departementId: string | undefined,
    @CurrentUser() utilisateur: UtilisateurEntity,
    @Req() requete: RequeteAuthentifiee,
    @Res() reponse: Response,
  ) {
    ({ du, au } = periodeFiltre(du, au));
    const { nomFichier, contenu } = await this.export_.exporter(etat, requete.roles ?? [], utilisateur.id, ueId, classeId, du, au, departementId);
    reponse.setHeader("Content-Type", "text/csv; charset=utf-8");
    reponse.setHeader("Content-Disposition", `attachment; filename="${nomFichier}"`);
    reponse.send(contenu);
  }
}
