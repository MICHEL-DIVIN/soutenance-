import { createParamDecorator, type ExecutionContext } from "@nestjs/common";
import type { RequeteAuthentifiee } from "../types.js";

/** Utilisateur résolu par `SessionAuthGuard` : `undefined` seulement sur une route `@Public()`. */
export const CurrentUser = createParamDecorator((_data: unknown, ctx: ExecutionContext) => {
  const requete = ctx.switchToHttp().getRequest<RequeteAuthentifiee>();
  return requete.utilisateur;
});
