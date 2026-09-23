import { CanActivate, ExecutionContext, Injectable } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { ROLES_KEY } from "../decorators/roles.decorator.js";
import { InterditException } from "../../common/exceptions/domain-exception.js";
import type { Role } from "../roles.js";
import type { RequeteAuthentifiee } from "../types.js";

/**
 * Porte `exigerRole` de `lib/server/contexte.ts`. Sans `@Roles(...)` sur la route, aucune restriction.
 * Avec, vérifie une INTERSECTION entre les rôles exigés et l'ensemble des rôles de l'utilisateur — un compte
 * peut cumuler plusieurs rôles (voir `deriverRoles`).
 */
@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const rolesRequis = this.reflector.getAllAndOverride<Role[]>(ROLES_KEY, [context.getHandler(), context.getClass()]);
    if (!rolesRequis || rolesRequis.length === 0) return true;

    const requete = context.switchToHttp().getRequest<RequeteAuthentifiee>();
    const rolesUtilisateur = requete.roles ?? [];
    const autorise = rolesRequis.some((role) => rolesUtilisateur.includes(role));
    if (!autorise) throw new InterditException();
    return true;
  }
}
