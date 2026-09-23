/**
 * Supabase impose TLS sur toute connexion Postgres ; le Postgres Docker local utilisé pour les tests
 * d'intégration/e2e (`docker-compose.test.yml`, ou le service Postgres de la CI) n'en propose pas.
 * Activer TLS pour tout hôte non local évite d'avoir un booléen d'environnement de plus à retenir.
 */
export function sslPourUrl(url: string): { rejectUnauthorized: false } | false {
  const hote = new URL(url).hostname;
  const local = hote === "localhost" || hote === "127.0.0.1" || hote === "postgres-test" || hote === "postgres";
  return local ? false : { rejectUnauthorized: false };
}
