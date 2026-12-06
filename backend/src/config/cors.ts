/**
 * Politique CORS (sites web autorisés à appeler l'API depuis un navigateur). L'application mobile n'est pas
 * concernée : CORS est une protection de navigateur, une application native ne l'applique pas.
 *
 * - `CORS_ORIGINS` renseignée : liste blanche explicite - jamais de joker, puisque `credentials: true` est
 *   nécessaire pour le cookie de session httpOnly du site web.
 * - vide en production : CORS **désactivé** (`false`) - aucune autorisation n'est renvoyée, aucun site tiers ne
 *   peut lire une réponse. C'est l'état par défaut sûr : le site web passe alors par son relais (`/api-ciras`,
 *   voir `web/next.config.ts`), qui appelle l'API de serveur à serveur, sans CORS. À renseigner seulement si le
 *   site appelle l'API directement depuis le navigateur.
 * - vide hors production : toutes les origines (`true`), pour le confort du développement local (site sur
 *   `localhost` ou sur l'IP réseau, API sur un autre port).
 */
export function origineCors(origines: string | undefined, production: boolean): string[] | boolean {
  const liste = (origines ?? "").split(",").map((o) => o.trim()).filter(Boolean);
  if (liste.length > 0) return liste;
  return !production;
}
