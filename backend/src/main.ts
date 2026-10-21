import "./config/fuseau.js"; // en premier : fixe le fuseau horaire avant toute manipulation de date
import { NestFactory } from "@nestjs/core";
import { ConfigService } from "@nestjs/config";
import { Logger, ValidationPipe } from "@nestjs/common";
import helmet from "helmet";
import cookieParser from "cookie-parser";
import { AppModule } from "./app.module.js";
import { HttpExceptionFilter } from "./common/filters/http-exception.filter.js";
import type { EnvVariables } from "./config/env.validation.js";

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  const config = app.get(ConfigService<EnvVariables, true>);

  app.use(helmet());
  app.use(cookieParser());
  // Render est derrière un reverse proxy : nécessaire pour que l'IP cliente (utilisée par le throttler) soit
  // la vraie IP de l'appelant plutôt que celle du proxy.
  app.getHttpAdapter().getInstance().set("trust proxy", 1);

  const origines = config.get("CORS_ORIGINS", { infer: true });
  app.enableCors({
    // Aucune restriction si CORS_ORIGINS est vide (développement) ; liste blanche explicite sinon — jamais de
    // wildcard, puisque `credentials: true` est nécessaire pour le cookie de session httpOnly du client web.
    origin: origines ? origines.split(",").map((o) => o.trim()) : true,
    credentials: true,
  });

  app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
  app.useGlobalFilters(new HttpExceptionFilter());

  // Le repli disque local (storage/local-disk.provider.ts) n'a de sens qu'en développement/tests : le système
  // de fichiers de Render est éphémère, tout justificatif y serait perdu au prochain redéploiement.
  if (config.get("NODE_ENV", { infer: true }) === "production" && !config.get("SUPABASE_URL", { infer: true })) {
    new Logger("Bootstrap").warn("SUPABASE_URL absent en production : les justificatifs seraient stockés sur un disque éphémère. Configurez le stockage Supabase avant le déploiement.");
  }

  await app.listen(config.get("PORT", { infer: true }));
}
await bootstrap();
