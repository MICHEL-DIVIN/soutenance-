import type { Request } from "express";
import type { UtilisateurEntity } from "../identity/entities/utilisateur.entity.js";
import type { Role } from "./roles.js";

/** Enrichie par `SessionAuthGuard` avant que la route ne s'exécute. */
export interface RequeteAuthentifiee extends Request {
  utilisateur?: UtilisateurEntity;
  roles?: Role[];
}
