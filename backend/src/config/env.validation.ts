import { z } from "zod";

/**
 * Schéma de validation des variables d'environnement, lu une seule fois au démarrage par `ConfigModule`
 * (voir `app.module.ts`). Toute variable manquante ou mal formée fait échouer le boot immédiatement plutôt
 * que de laisser l'application démarrer dans un état à moitié configuré (ex. sans base de données, sans
 * passerelle SMS alors qu'un fournisseur a été choisi).
 */
const schema = z
  .object({
    NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
    PORT: z.coerce.number().int().positive().default(3001),

    // Base de données : Postgres local dans Docker (docker-compose.yml). Les deux URL pointent la même base ; elles
    // restent distinctes pour pouvoir revenir à Supabase (désactivé, voir .env), où DATABASE_URL est le pooler
    // transaction (port 6543, application) et DIRECT_URL le pooler session (port 5432, migrations TypeORM -
    // voir database/data-source.ts).
    DATABASE_URL: z.string().url(),
    DIRECT_URL: z.string().url(),

    // Chiffrement au repos des données sensibles (identité, justificatifs) - voir common/util/chiffrement.ts.
    // Clé AES-256 (32 octets) encodée en base64url ; générée une fois avec
    // `node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"`. Sa perte rend
    // irrécupérables toutes les données déjà chiffrées avec elle : à sauvegarder comme un secret de premier ordre,
    // jamais dans le dépôt.
    CIRAS_CLE_CHIFFREMENT: z
      .string()
      .refine((v) => Buffer.from(v, "base64url").length === 32, "doit être une clé de 32 octets encodée en base64url"),

    // Origines autorisées en CORS pour le front web (Next.js), séparées par des virgules. Vide : CORS désactivé en
    // production, ouvert en développement (voir config/cors.ts).
    CORS_ORIGINS: z.string().optional(),
    // Fuseau horaire de l'établissement (voir config/fuseau.ts) - lu avant ConfigModule, déclaré ici pour mémoire.
    CIRAS_FUSEAU: z.string().optional(),

    // Passerelle SMS (CU19) : voir lib/server/passerelle-sms.ts côté Next.js, logique portée à l'identique.
    CIRAS_SMS_FOURNISSEUR: z.enum(["gesflow", "twilio", "africastalking", "d7"]).optional(),
    CIRAS_SMS_COMPTE: z.string().optional(),
    CIRAS_SMS_SECRET: z.string().optional(),
    CIRAS_SMS_EXPEDITEUR: z.string().optional(),
    CIRAS_SMS_URL: z.string().url().optional(),

    // Notifications push : jeton d'accès Expo, facultatif (n'est exigé que si la « sécurité renforcée des
    // notifications » est activée sur le projet Expo).
    EXPO_ACCESS_TOKEN: z.string().optional(),
    CIRAS_SMS_DESTINATAIRES_AUTORISES: z.string().optional(),

    // [SUPABASE - inactif avec le Postgres local, qui n'utilise pas TLS] Certificat racine (PEM) de l'autorité de
    // Supabase : active la vérification complète du certificat de la base
    // (voir database/ssl.ts). Facultatif pour ne pas casser un déploiement existant ; sans lui, un avertissement
    // est journalisé à chaque démarrage.
    CIRAS_DB_CA_CERT: z.string().optional(),

    // Périmètre du campus (CU10, géofencing) : actif seulement si LAT et LNG sont tous les deux renseignés.
    CIRAS_CAMPUS_LAT: z.coerce.number().optional(),
    CIRAS_CAMPUS_LNG: z.coerce.number().optional(),
    CIRAS_CAMPUS_RAYON: z.coerce.number().positive().default(300),
    CIRAS_GEOFENCE: z.enum(["on", "off"]).default("on"),

    // [SUPABASE - désactivé dans .env, Cloudinary prend le relais] Stockage des justificatifs (CU17) : bucket
    // Supabase Storage privé. Sans configuration complète, un
    // stockage disque local de secours est utilisé (uniquement adapté au développement/tests - voir
    // storage/local-disk.provider.ts - jamais à un déploiement Render, dont le système de fichiers est éphémère).
    SUPABASE_URL: z.string().url().optional(),
    SUPABASE_SERVICE_ROLE_KEY: z.string().optional(),
    SUPABASE_STORAGE_BUCKET: z.string().default("justificatifs"),

    // Cloudinary (prioritaire sur Supabase quand il est configuré) : les trois valeurs vont ensemble. Les fichiers
    // y sont envoyés chiffrés et en livraison privée (voir storage/cloudinary-storage.provider.ts).
    CLOUDINARY_CLOUD_NAME: z.string().trim().min(1).optional(),
    CLOUDINARY_API_KEY: z.string().trim().min(1).optional(),
    CLOUDINARY_API_SECRET: z.string().trim().min(1).optional(),

    // Modèle de langage de l'assistant d'avancement (CU25) : Qwen sur notre propre serveur, API compatible OpenAI
    // (vLLM, Ollama, llama.cpp). Sans LLM_URL, l'assistant répond seul à partir des calculs.
    LLM_URL: z.string().trim().url().optional(),
    LLM_MODELE: z.string().trim().min(1).default("qwen2.5-7b-instruct"),
    LLM_CLE: z.string().trim().min(1).optional(),
    LLM_DELAI_MS: z.coerce.number().int().min(1000).max(120_000).default(12_000),
  })
  // Gesflow et D7 n'ont qu'une clé (CIRAS_SMS_SECRET) : pas de compte à fournir.
  .refine(
    (v) =>
      v.CIRAS_SMS_FOURNISSEUR === undefined ||
      (!!v.CIRAS_SMS_SECRET && (v.CIRAS_SMS_FOURNISSEUR === "gesflow" || v.CIRAS_SMS_FOURNISSEUR === "d7" || !!v.CIRAS_SMS_COMPTE)),
    {
      message: "CIRAS_SMS_COMPTE et CIRAS_SMS_SECRET sont obligatoires dès que CIRAS_SMS_FOURNISSEUR est renseigné (Gesflow et D7 : CIRAS_SMS_SECRET seul).",
      path: ["CIRAS_SMS_FOURNISSEUR"],
    },
  )
  .refine((v) => v.CIRAS_SMS_FOURNISSEUR !== "twilio" || !!v.CIRAS_SMS_EXPEDITEUR, {
    message: "CIRAS_SMS_EXPEDITEUR est obligatoire pour le fournisseur Twilio.",
    path: ["CIRAS_SMS_EXPEDITEUR"],
  })
  .refine((v) => (v.CIRAS_CAMPUS_LAT === undefined) === (v.CIRAS_CAMPUS_LNG === undefined), {
    message: "CIRAS_CAMPUS_LAT et CIRAS_CAMPUS_LNG doivent être renseignés ensemble, ou pas du tout.",
    path: ["CIRAS_CAMPUS_LAT"],
  })
  .refine((v) => [v.CLOUDINARY_CLOUD_NAME, v.CLOUDINARY_API_KEY, v.CLOUDINARY_API_SECRET].filter((x) => x !== undefined).length % 3 === 0, {
    message: "CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY et CLOUDINARY_API_SECRET doivent être renseignés ensemble, ou pas du tout.",
    path: ["CLOUDINARY_CLOUD_NAME"],
  })
  .refine((v) => (v.SUPABASE_URL === undefined) === (v.SUPABASE_SERVICE_ROLE_KEY === undefined), {
    message: "SUPABASE_URL et SUPABASE_SERVICE_ROLE_KEY doivent être renseignés ensemble, ou pas du tout.",
    path: ["SUPABASE_URL"],
  });

export type EnvVariables = z.infer<typeof schema>;

/** Passé à `ConfigModule.forRoot({ validate })` : lève une erreur lisible au démarrage si l'env est invalide. */
export function validate(config: Record<string, unknown>): EnvVariables {
  const resultat = schema.safeParse(config);
  if (!resultat.success) {
    const detail = resultat.error.issues.map((i) => `  - ${i.path.join(".")}: ${i.message}`).join("\n");
    throw new Error(`Configuration invalide (variables d'environnement) :\n${detail}`);
  }
  return resultat.data;
}
