import { CanActivate, ExecutionContext, Injectable } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { IS_PUBLIC_KEY } from "../../common/decorators/public.decorator.js";
import { SessionService } from "../services/session.service.js";
import { deriverRoles } from "../roles.js";
import { NonAuthentifieException } from "../../common/exceptions/domain-exception.js";
import { extraireJeton } from "../jeton.js";
import type { RequeteAuthentifiee } from "../types.js";

/**
 * Porte `lireToken` + `utilisateurDuToken` de `lib/server/contexte.ts`. Une route `@Public()` (connexion,
 * activation, mot de passe oublié...) n'exige rien ; toute autre route sans session valide reçoit 401
 * `NON_AUTHENTIFIE`.
 */
@Injectable()
export class SessionAuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly sessions: SessionService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const estPublique = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [context.getHandler(), context.getClass()]);
    const requete = context.switchToHttp().getRequest<RequeteAuthentifiee>();

    const jeton = extraireJeton(requete);
    if (!jeton) {
      if (estPublique) return true;
      throw new NonAuthentifieException();
    }

    const session = await this.sessions.resoudre(jeton);
    if (!session) {
      if (estPublique) return true;
      throw new NonAuthentifieException();
    }

    requete.utilisateur = session.utilisateur;
    requete.roles = deriverRoles(session.utilisateur);
    requete.sessionId = session.id;
    requete.sessionClient = session.client;
    return true;
  }
}
