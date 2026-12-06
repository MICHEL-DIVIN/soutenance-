import { Body, Controller, Delete, HttpCode, HttpStatus, Param, Post, Req } from "@nestjs/common";
import { IsIn, IsNotEmpty, IsString, MaxLength } from "class-validator";
import { Roles } from "../auth/decorators/roles.decorator.js";
import type { RequeteAuthentifiee } from "../auth/types.js";
import { PushService } from "./push.service.js";
import { PLATEFORMES_PUSH, type PlateformePush } from "./entities/jeton-push.entity.js";

class JetonPushDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  jeton!: string;

  @IsIn(PLATEFORMES_PUSH)
  plateforme!: PlateformePush;
}

/**
 * Enregistrement du téléphone pour les notifications push - application mobile uniquement, donc étudiants et
 * enseignants (le personnel administratif ne peut pas se connecter depuis le mobile). Le jeton est rattaché à
 * la session courante : il disparaît avec elle (déconnexion, mot de passe changé, suspension, expiration).
 */
@Roles("etudiant", "enseignant")
@Controller("notifications/push-token")
export class PushController {
  constructor(private readonly push: PushService) {}

  @Post()
  @HttpCode(HttpStatus.NO_CONTENT)
  async enregistrer(@Req() requete: RequeteAuthentifiee, @Body() dto: JetonPushDto): Promise<void> {
    await this.push.enregistrer(requete.utilisateur!.id, requete.sessionId!, dto.jeton, dto.plateforme);
  }

  @Delete(":jeton")
  @HttpCode(HttpStatus.NO_CONTENT)
  async retirer(@Req() requete: RequeteAuthentifiee, @Param("jeton") jeton: string): Promise<void> {
    await this.push.retirer(requete.utilisateur!.id, jeton);
  }
}
