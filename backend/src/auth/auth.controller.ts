import { Body, Controller, Get, HttpCode, HttpStatus, Post, Req, Res } from "@nestjs/common";
import { Throttle } from "@nestjs/throttler";
import type { Request, Response } from "express";
import { Public } from "../common/decorators/public.decorator.js";
import { AllowWhilePasswordChangeRequired } from "./decorators/allow-while-password-change-required.decorator.js";
import { CurrentUser } from "./decorators/current-user.decorator.js";
import { AuthService } from "./services/auth.service.js";
import { ConnexionDto } from "./dto/connexion.dto.js";
import { ActivationDto } from "./dto/activation.dto.js";
import { ChangerMotDePasseDto } from "./dto/changer-mot-de-passe.dto.js";
import { MotDePasseOublieConfirmationDto, MotDePasseOublieDto } from "./dto/mot-de-passe-oublie.dto.js";
import { TelephoneConfirmationDto, TelephoneDto } from "./dto/telephone.dto.js";
import { COOKIE_SESSION, extraireJeton, optionsCookieSession } from "./jeton.js";
import { appareilDeConnexion } from "./appareil.js";
import type { UtilisateurEntity } from "../identity/entities/utilisateur.entity.js";
import type { Role } from "./roles.js";

const DUREE_COOKIE_MS = 7 * 24 * 60 * 60 * 1000;

@Controller("auth")
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  /** 20/min : aucune protection anti-bruteforce n'existait avant la bascule NestJS, voir le plan de sécurité. */
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @Public()
  @Post("connexion")
  @HttpCode(HttpStatus.OK)
  async connexion(@Body() corps: ConnexionDto, @Req() requete: Request, @Res({ passthrough: true }) reponse: Response) {
    const client = corps.client ?? "web";
    const appareil = appareilDeConnexion({ identifiantAppareil: corps.identifiantAppareil, appareilDecrit: corps.appareilDecrit, userAgent: requete.headers["user-agent"] });
    const resultat = await this.auth.connexion(corps.identifiant, corps.motDePasse, client, appareil);

    if (client === "web") {
      reponse.cookie(COOKIE_SESSION, resultat.jeton, { httpOnly: true, path: "/", maxAge: DUREE_COOKIE_MS, ...optionsCookieSession() });
      return { profil: resultat.profil };
    }
    return { profil: resultat.profil, token: resultat.jeton };
  }

  @Public()
  @Post("deconnexion")
  @HttpCode(HttpStatus.OK)
  async deconnexion(@Req() requete: Request, @Res({ passthrough: true }) reponse: Response) {
    const jeton = extraireJeton(requete);
    await this.auth.deconnexion(jeton);
    reponse.clearCookie(COOKIE_SESSION, { path: "/", ...optionsCookieSession() });
    return { ok: true };
  }

  @AllowWhilePasswordChangeRequired()
  @Get("moi")
  moi(@CurrentUser() utilisateur: UtilisateurEntity, @Req() requete: Request & { roles?: Role[] }) {
    return this.auth.moi(utilisateur, requete.roles ?? []);
  }

  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Public()
  @Post("activation")
  @HttpCode(HttpStatus.OK)
  async activation(@Body() corps: ActivationDto) {
    const resultat = await this.auth.activation(corps.matricule, corps.motDePasse, corps.identifiantAppareil, corps.appareilDecrit ?? "", {
      dateNaissance: corps.dateNaissance,
      code: corps.code,
    });
    return { profil: resultat.profil, token: resultat.jeton };
  }

  @AllowWhilePasswordChangeRequired()
  @Post("mot-de-passe")
  @HttpCode(HttpStatus.OK)
  async changerMotDePasse(@CurrentUser() utilisateur: UtilisateurEntity, @Body() corps: ChangerMotDePasseDto) {
    await this.auth.changerMotDePasse(utilisateur, corps.actuel, corps.nouveau);
    return { ok: true };
  }

  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @Public()
  @Post("mot-de-passe-oublie")
  @HttpCode(HttpStatus.OK)
  async motDePasseOublie(@Body() corps: MotDePasseOublieDto) {
    await this.auth.motDePasseOublie(corps.identifiant, corps.contact);
    return { message: "Si les informations correspondent à un compte, un code a été envoyé par SMS." };
  }

  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Public()
  @Post("mot-de-passe-oublie/confirmation")
  @HttpCode(HttpStatus.OK)
  async motDePasseOublieConfirmation(@Body() corps: MotDePasseOublieConfirmationDto) {
    await this.auth.motDePasseOublieConfirmation(corps.identifiant, corps.code, corps.nouveau);
    return { ok: true };
  }

  @Post("telephone")
  @Throttle({ default: { limit: 3, ttl: 60_000 } })
  @HttpCode(HttpStatus.OK)
  async telephone(@CurrentUser() utilisateur: UtilisateurEntity, @Body() corps: TelephoneDto) {
    await this.auth.telephone(utilisateur, corps.nouveauContact);
    return { message: "Un code de confirmation a été envoyé au nouveau numéro." };
  }

  @Post("telephone/confirmation")
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @HttpCode(HttpStatus.OK)
  async telephoneConfirmation(@CurrentUser() utilisateur: UtilisateurEntity, @Body() corps: TelephoneConfirmationDto) {
    await this.auth.telephoneConfirmation(utilisateur, corps.code);
    return { ok: true };
  }
}
