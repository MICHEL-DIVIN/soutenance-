import { SetMetadata } from "@nestjs/common";
import type { Role } from "../roles.js";

/**
 * Porte `exigerRole(ctx, ...roles)` de `lib/server/contexte.ts`. `RolesGuard` vérifie une INTERSECTION entre
 * les rôles exigés et l'ensemble des rôles de l'utilisateur (`deriverRoles`) - un utilisateur peut cumuler
 * plusieurs rôles (ex. enseignant + direction), ce n'est jamais une égalité stricte.
 */
export const ROLES_KEY = "roles";
export const Roles = (...roles: Role[]) => SetMetadata(ROLES_KEY, roles);
