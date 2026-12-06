import { Logger, Module } from "@nestjs/common";
import { ConfigModule, ConfigService } from "@nestjs/config";
import { TypeOrmModule } from "@nestjs/typeorm";
import type { EnvVariables } from "../config/env.validation.js";
import { avertissementTls, sslPourUrl } from "./ssl.js";

/**
 * Connexion applicative à Postgres : une base locale dans Docker (`docker-compose.yml`, `DATABASE_URL`).
 * [SUPABASE - désactivé] Elle passait par le pooler Supabase en mode transaction (port 6543), à Dublin : 100 à
 * 200 ms par aller-retour. Les chaînes Supabase restent en commentaire dans `.env` pour un retour éventuel.
 * Remplace `lib/server/db.ts` (le fichier JSON) : plus de cache mémoire ni d'écriture atomique par renommage,
 * c'est Postgres qui porte la durabilité et les transactions désormais.
 *
 * `synchronize: false` de façon permanente, y compris en développement : le schéma n'évolue que par migrations
 * explicites (voir `database/data-source.ts`, qui utilise `DIRECT_URL`). [SUPABASE] Avec Supabase, `DIRECT_URL`
 * était le pooler en mode session, car le mode transaction de PgBouncer ne supporte pas fiablement les
 * opérations DDL des migrations.
 *
 * Chaque module métier enregistre ses propres entités via `TypeOrmModule.forFeature([...])` ;
 * `autoLoadEntities: true` les fait remonter automatiquement ici, sans glob de fichiers à maintenir.
 */
@Module({
  imports: [
    TypeOrmModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService<EnvVariables, true>) => {
        const url = config.get("DATABASE_URL", { infer: true });
        const avertissement = avertissementTls(url);
        if (avertissement) new Logger("Base de données").warn(avertissement);
        return {
          type: "postgres" as const,
          url,
          ssl: sslPourUrl(url),
          synchronize: false,
          autoLoadEntities: true,
          // Pool explicite : 10 connexions suffisent à l'API (les requêtes d'un écran mobile partent en parallèle) et
          // laissent de la place au CLI de migrations (max_connections=50 dans docker-compose.yml). Une connexion
          // qui ne répond pas échoue en 5 s au lieu de pendre indéfiniment.
          poolSize: 10,
          extra: { idleTimeoutMillis: 30_000, connectionTimeoutMillis: 5_000 },
          // La journalisation SQL n'est utile qu'en développement ; en production elle noierait les logs Render.
          logging: config.get("NODE_ENV", { infer: true }) === "development" ? (["error", "warn"] as const) : (["error"] as const),
        };
      },
    }),
  ],
})
export class DatabaseModule {}
