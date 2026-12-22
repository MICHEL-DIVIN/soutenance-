import { Body, Controller, Get, HttpCode, HttpStatus, Param, Post, Req } from "@nestjs/common";
import { Roles } from "../auth/decorators/roles.decorator.js";
import { Journaliser } from "../systeme/journaliser.js";
import { CurrentUser } from "../auth/decorators/current-user.decorator.js";
import { PointageService } from "./services/pointage.service.js";
import { PresenceManuelleDto } from "./dto/presences-manuelles.dto.js";
import type { UtilisateurEntity } from "../identity/entities/utilisateur.entity.js";
import type { RequeteAuthentifiee } from "../auth/types.js";

/** CU4, CU8, CU9, CU11, CU12 - toujours l'enseignant titulaire OU remplaçant de la séance (vérifié dans le service). */
@Roles("enseignant")
@Controller("seances")
export class PointageSeancesController {
  constructor(private readonly pointage: PointageService) {}

  @Post(":id/demarrage")
  @HttpCode(HttpStatus.OK)
  demarrer(@Param("id") id: string, @CurrentUser() utilisateur: UtilisateurEntity, @Req() requete: RequeteAuthentifiee) {
    return this.pointage.demarrer(id, utilisateur.id, { id: requete.sessionId, client: requete.sessionClient });
  }

  @Get(":id/qr")
  qr(@Param("id") id: string, @CurrentUser() utilisateur: UtilisateurEntity) {
    return this.pointage.qrCourant(id, utilisateur.id);
  }

  @Get(":id/appel")
  appel(@Param("id") id: string, @CurrentUser() utilisateur: UtilisateurEntity) {
    return this.pointage.appel(id, utilisateur.id);
  }

  @Post(":id/presences")
  @HttpCode(HttpStatus.OK)
  @Journaliser({
    action: "presence_saisie",
    cible: async (c) => `${await c.decrire.utilisateur(String(c.body.etudiantId ?? ""))}, ${await c.decrire.seance(c.params.id)}`,
    details: (c) => (c.body.statut === "present" ? "présent" : "absent"),
  })
  presenceManuelle(@Param("id") id: string, @CurrentUser() utilisateur: UtilisateurEntity, @Body() dto: PresenceManuelleDto) {
    return this.pointage.presenceManuelle(id, utilisateur.id, dto);
  }

  @Post(":id/cloture")
  @HttpCode(HttpStatus.OK)
  cloturer(@Param("id") id: string, @CurrentUser() utilisateur: UtilisateurEntity, @Req() requete: RequeteAuthentifiee) {
    return this.pointage.cloturer(id, utilisateur.id, { id: requete.sessionId, client: requete.sessionClient });
  }
}
