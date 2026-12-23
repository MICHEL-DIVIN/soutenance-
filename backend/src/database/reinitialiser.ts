import "dotenv/config";
import { existsSync, statSync } from "node:fs";
import { DataSource } from "typeorm";
import { sslPourUrl } from "./ssl.js";

/**
 * Vide toutes les tables de données (la table `migrations`, le catalogue fixe des niveaux `niveaux`, rempli par
 * les migrations et que les seeds ne rechargent pas, et le schéma restent) avant de recharger un jeu
 * propre avec `npm run seed` puis `npm run seed:demo`. Opération irréversible : le script refuse de tourner
 * sans les deux garde-fous ci-dessous.
 *
 *   --hote=<nom d'hôte>        doit être l'hôte de DIRECT_URL : on sait sur quelle base on frappe ;
 *   --sauvegarde=<fichier>     un pg_dump de cette base, déjà fait et non vide.
 *
 * Usage : npm run db:reinitialiser -- --hote=<hôte> --sauvegarde=<fichier.dump>
 * (lit backend/.env - DIRECT_URL, comme les migrations et les seeds).
 *
 * Les fichiers déposés dans le stockage (justificatifs, photos) ne sont pas touchés : seules leurs lignes en
 * base disparaissent.
 */
const argument = (nom: string) => process.argv.find((a) => a.startsWith(`--${nom}=`))?.slice(nom.length + 3);

async function main() {
  const url = process.env.DIRECT_URL;
  if (!url) throw new Error("DIRECT_URL absent de l'environnement.");
  const hote = new URL(url).hostname;
  if (argument("hote") !== hote) throw new Error(`Refusé : passez --hote=${hote} pour confirmer la base visée.`);
  const sauvegarde = argument("sauvegarde");
  if (!sauvegarde || !existsSync(sauvegarde) || statSync(sauvegarde).size === 0) {
    throw new Error("Refusé : --sauvegarde doit désigner un pg_dump existant et non vide de cette base.");
  }

  const dataSource = new DataSource({ type: "postgres", url, ssl: sslPourUrl(url), synchronize: false });
  await dataSource.initialize();
  const tables: string[] = (
    await dataSource.query(`SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename NOT IN ('migrations', 'niveaux') ORDER BY tablename`)
  ).map((r: { tablename: string }) => r.tablename);
  await dataSource.transaction(async (m) => {
    await m.query(`TRUNCATE ${tables.map((t) => `"${t}"`).join(", ")} RESTART IDENTITY CASCADE`);
  });
  await dataSource.destroy();
  console.log(`${tables.length} tables vidées sur ${hote} (schéma, migrations et niveaux conservés).`);
}

await main();
