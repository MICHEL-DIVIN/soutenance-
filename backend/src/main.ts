import "./config/fuseau.js"; // en premier : fixe le fuseau horaire avant toute manipulation de date
import { NestFactory } from "@nestjs/core";
import { ConfigService } from "@nestjs/config";
import { origineCors } from "./config/cors.js";
import { Logger, ValidationPipe } from "@nestjs/common";
import helmet from "helmet";
import cookieParser from "cookie-parser";
import compression from "compression";
import { AppModule } from "./app.module.js";
import { HttpExceptionFilter } from "./common/filters/http-exception.filter.js";
import type { EnvVariables } from "./config/env.validation.js";

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  const config = app.get(ConfigService<EnvVariables, true>);

  app.use(helmet());
  // Compression gzip des réponses JSON : `presences/moi` (62 Ko) et `cahier-de-texte` (58 Ko) passent à une dizaine de
  // Ko, ce qui compte sur une connexion mobile. Seuil à 1 Ko : en dessous, le gain ne vaut pas le coût processeur.
  app.use(compression({ threshold: 1024 }));
  app.use(cookieParser());
  // Render est derrière un reverse proxy : nécessaire pour que l'IP cliente (utilisée par le throttler) soit
  // la vraie IP de l'appelant plutôt que celle du proxy.
  app.getHttpAdapter().getInstance().set("trust proxy", 1);

  // Voir config/cors.ts : liste blanche si renseignée ; vide = désactivé en production, ouvert en développement.
  app.enableCors({
    origin: origineCors(config.get("CORS_ORIGINS", { infer: true }), config.get("NODE_ENV", { infer: true }) === "production"),
    credentials: true,
  });

  app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
  app.useGlobalFilters(new HttpExceptionFilter());

  // Le repli disque local (storage/local-disk.provider.ts) n'a de sens qu'en développement/tests : le système
  // de fichiers de Render est éphémère, tout justificatif y serait perdu au prochain redéploiement.
  if (
    config.get("NODE_ENV", { infer: true }) === "production" &&
    !config.get("CLOUDINARY_CLOUD_NAME", { infer: true }) &&
    !config.get("SUPABASE_URL", { infer: true })
  ) {
    new Logger("Bootstrap").warn("Ni Cloudinary ni Supabase configurés en production : les justificatifs seraient stockés sur un disque éphémère. Configurez le stockage avant le déploiement.");
  }

  await app.listen(config.get("PORT", { infer: true }));
}
await bootstrap();
