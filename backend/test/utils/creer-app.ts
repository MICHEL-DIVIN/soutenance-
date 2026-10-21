import { Test, type TestingModuleBuilder } from "@nestjs/testing";
import { INestApplication, ValidationPipe } from "@nestjs/common";
import cookieParser from "cookie-parser";
import { AppModule } from "../../src/app.module.js";
import { HttpExceptionFilter } from "../../src/common/filters/http-exception.filter.js";

/**
 * Reproduit exactement le bootstrap de `src/main.ts` (pipes, filtre, cookie-parser) pour que les tests e2e
 * exercent le même comportement qu'en production, pas une version allégée. Utilisé par chaque
 * `*.e2e-spec.ts`.
 */
export async function creerAppDeTest(configurer?: (module: TestingModuleBuilder) => TestingModuleBuilder): Promise<INestApplication> {
  const constructeur = Test.createTestingModule({ imports: [AppModule] });
  // Permet à un test de remplacer un fournisseur (ex. le transport des notifications push, pour ne jamais
  // joindre les serveurs d'Expo) sans dupliquer ce bootstrap.
  const moduleFixture = await (configurer ? configurer(constructeur) : constructeur).compile();
  const app = moduleFixture.createNestApplication();
  app.use(cookieParser());
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
  app.useGlobalFilters(new HttpExceptionFilter());
  await app.init();
  return app;
}
