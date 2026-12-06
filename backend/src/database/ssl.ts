/**
 * [SUPABASE - désactivé en développement] Supabase impose TLS sur toute connexion Postgres. Le Postgres Docker
 * local (`docker-compose.yml` en développement, `docker-compose.test.yml` pour les tests d'intégration/e2e, ou le
 * service Postgres de la CI) n'en propose pas.
 * Activer TLS pour tout hôte non local évite d'avoir un booléen d'environnement de plus à retenir.
 *
 * Vérification du certificat : Supabase signe ses certificats avec sa propre autorité, absente des magasins
 * publics. Fournie par `CIRAS_DB_CA_CERT` (contenu PEM du certificat racine téléchargé depuis le tableau de bord
 * Supabase, « Database settings » → « SSL configuration »), elle permet une vérification complète : la connexion
 * refuse alors tout serveur qui ne présente pas un certificat signé par cette autorité (interception impossible).
 * Sans elle, la connexion reste chiffrée mais sans vérification du serveur, et un avertissement est journalisé au
 * démarrage (`avertissementTls`).
 */
export type OptionsSsl = false | { rejectUnauthorized: boolean; ca?: string };

const HOTES_LOCAUX = new Set(["localhost", "127.0.0.1", "postgres-test", "postgres"]);

export const estHoteLocal = (url: string) => HOTES_LOCAUX.has(new URL(url).hostname);

/** Les plateformes d'hébergement stockent souvent un PEM sur une seule ligne, avec des « \n » littéraux. */
const normaliserPem = (pem: string) => pem.replace(/\\n/g, "\n").trim();

export function sslPourUrl(url: string, autorite: string | undefined = process.env.CIRAS_DB_CA_CERT): OptionsSsl {
  if (estHoteLocal(url)) return false;
  if (autorite?.trim()) return { rejectUnauthorized: true, ca: normaliserPem(autorite) };
  return { rejectUnauthorized: false };
}

/** Message à journaliser au démarrage quand la base distante est jointe sans vérification du certificat. */
export function avertissementTls(url: string, autorite: string | undefined = process.env.CIRAS_DB_CA_CERT): string | null {
  if (estHoteLocal(url) || autorite?.trim()) return null;
  return (
    "Connexion à la base chiffrée mais SANS vérification du certificat du serveur : renseignez CIRAS_DB_CA_CERT " +
    "avec le certificat racine de Supabase pour empêcher toute interception."
  );
}
