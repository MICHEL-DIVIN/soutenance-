import type { Request } from "express";

export const COOKIE_SESSION = "ciras_session";

/**
 * `SameSite=Lax` suffit en développement (deux ports sur `localhost` sont des origines différentes mais un
 * même SITE pour les navigateurs — la politique SameSite compare des sites, pas des origines) et pour un
 * déploiement où web et API partagent un domaine. En production réelle (Vercel + Render, deux domaines
 * distincts), il faut `SameSite=None` — qui exige `Secure` — sans quoi le navigateur retient simplement le
 * cookie côté client sans jamais le renvoyer à l'API sur les requêtes cross-site.
 */
export function optionsCookieSession(): { sameSite: "lax" | "none"; secure: boolean } {
  const production = process.env.NODE_ENV === "production";
  return { sameSite: production ? "none" : "lax", secure: production };
}

/** Transport double : `Authorization: Bearer <jeton>` (mobile) en priorité, sinon le cookie web. Partagé par
 * `SessionAuthGuard` (résolution) et `AuthController` (déconnexion — a besoin du jeton brut, pas seulement de
 * l'utilisateur, pour ne supprimer QUE la session courante). */
export function extraireJeton(requete: Request): string | null {
  const entete = requete.headers.authorization;
  if (entete?.startsWith("Bearer ")) return entete.slice("Bearer ".length).trim();
  const cookies = requete.cookies as Record<string, string> | undefined;
  return cookies?.[COOKIE_SESSION] ?? null;
}
