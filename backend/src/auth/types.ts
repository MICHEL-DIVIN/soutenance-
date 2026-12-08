import type { Request } from "express";
import type { UtilisateurEntity } from "../identity/entities/utilisateur.entity.js";
import type { ClientSession } from "./entities/enums.js";
import type { Role } from "./roles.js";

/** Enrichie par `SessionAuthGuard` avant que la route ne s'exécute. */
export interface RequeteAuthentifiee extends Request {
  utilisateur?: UtilisateurEntity;
  roles?: Role[];
  /** Session résolue - sert à rattacher un jeton de notification push à la session qui l'a enregistré. */
  sessionId?: string;
  /** Client de la session (web / mobile) - sert à ne recaler l'expiration que pour la tablette web. */
  sessionClient?: ClientSession;
}
