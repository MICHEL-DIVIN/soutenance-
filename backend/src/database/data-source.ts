import "dotenv/config";
import { DataSource } from "typeorm";
import { sslPourUrl } from "./ssl.js";

/**
 * DataSource dédiée au CLI de migrations TypeORM (`npm run migration:*`, voir package.json).
 * Séparée de `database.module.ts` (utilisé par l'application au démarrage) pour deux raisons :
 *   1. elle se connecte via `DIRECT_URL` : le Postgres Docker local (même base que `DATABASE_URL`).
 *      [SUPABASE - désactivé] C'était le pooler Supabase en mode session (port 5432) : le pooler en mode
 *      transaction (`DATABASE_URL`, port 6543) ne supporte pas fiablement les opérations DDL/`prepared
 *      statements` qu'exécutent les migrations ;
 *   2. elle est exécutée hors du conteneur d'injection de dépendances Nest, directement par le CLI TypeORM
 *      (`typeorm-ts-node-esm`, cohérent avec le `"type": "module"`/`nodenext` du projet).
 *
 * Les entités sont listées explicitement au fil des phases (une fois écrites, sous `src/**\/*.entity.ts`) plutôt
 * que chargées par glob, pour que le CLI voit exactement les mêmes classes que l'application au runtime.
 */
const url = process.env.DIRECT_URL;
if (!url) throw new Error("DIRECT_URL manquant : renseignez-le dans backend/.env avant de lancer une migration.");

export const AppDataSource = new DataSource({
  type: "postgres",
  url,
  ssl: sslPourUrl(url),
  entities: ["src/**/*.entity.ts"],
  migrations: ["src/database/migrations/*.ts"],
  synchronize: false,
});
