import { CanActivate, ExecutionContext, Injectable } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { ALLOW_WHILE_PASSWORD_CHANGE_REQUIRED_KEY } from "../decorators/allow-while-password-change-required.decorator.js";
import { MotDePasseAChangerException } from "../../common/exceptions/domain-exception.js";
import type { RequeteAuthentifiee } from "../types.js";

/**
 * Porte `PERMISES_AVANT_CHANGEMENT` de `lib/server/facade.ts` (CU25, exception 2) : tant que
 * `motDePasseAChanger` est vrai, tout est refusé sauf les routes marquées `@AllowWhilePasswordChangeRequired()`.
 * Liste blanche à défaut-refus (contrairement à l'ancienne liste blanche implicite de `facade.ts`).
 */
@Injectable()
export class MustChangePasswordGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const requete = context.switchToHttp().getRequest<RequeteAuthentifiee>();
    if (!requete.utilisateur?.motDePasseAChanger) return true;

    const autorisee = this.reflector.getAllAndOverride<boolean>(ALLOW_WHILE_PASSWORD_CHANGE_REQUIRED_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (autorisee) return true;

    throw new MotDePasseAChangerException();
  }
}
