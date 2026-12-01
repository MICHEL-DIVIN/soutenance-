import { Logger, Module } from "@nestjs/common";
import { ConfigModule, ConfigService } from "@nestjs/config";
import { TypeOrmModule } from "@nestjs/typeorm";
import type { EnvVariables } from "../config/env.validation.js";
import { avertissementTls, sslPourUrl } from "./ssl.js";

/**
 * Connexion applicative à PostgreSQL via `DATABASE_URL` (base locale Docker en développement).
 * Remplace `lib/server/db.ts` (le fichier JSON) : plus de cache mémoire ni d'écriture atomique par renommage,
 * c'est Postgres qui porte la durabilité et les transactions désormais.
 *
 * `synchronize: false` de façon permanente : le schéma n'évolue que par migrations explicites
 * (voir `database/data-source.ts`, qui utilise `DIRECT_URL` pour les migrations).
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
          // La journalisation SQL n'est utile qu'en développement ; en production elle noierait les logs Render.
          logging: config.get("NODE_ENV", { infer: true }) === "development" ? (["error", "warn"] as const) : (["error"] as const),
        };
      },
    }),
  ],
})
export class DatabaseModule {}
