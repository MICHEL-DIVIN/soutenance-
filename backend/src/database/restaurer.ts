import "dotenv/config";
import "../config/fuseau.js";
import { readFile } from "node:fs/promises";
import { createInterface } from "node:readline/promises";
import { DataSource } from "typeorm";
import { sslPourUrl } from "./ssl.js";
import { lireSauvegarde, restaurer } from "./restauration.js";

/**
 * Restaure une sauvegarde eduKa (CU48, RG45) dans la base désignée par DIRECT_URL.
 *
 * Usage (depuis backend/, lit backend/.env) :
 *   npm run build
 *   node dist/database/restaurer.js --fichier eduka-2026-12-18.json [--remplacer] [--oui]
 *
 * Le fichier peut être celui téléchargé depuis la page Sauvegarde (JSON lisible) ou celui récupéré tel quel
 * dans le stockage (chiffré : il faut la même CIRAS_CLE_CHIFFREMENT que le serveur qui l'a produit).
 * La base doit déjà avoir le schéma, à la même migration que la sauvegarde (npm run migration:run).
 * --remplacer efface d'abord toutes les données présentes ; sans lui, la base doit être vide.
 * Tout se fait en une transaction : en cas d'erreur, la base reste telle qu'elle était.
 */
function argument(nom: string): string | undefined {
  const i = process.argv.indexOf(`--${nom}`);
  return i > 0 ? process.argv[i + 1]?.trim() : undefined;
}

async function main(): Promise<void> {
  const fichier = argument("fichier");
  if (!fichier) throw new Error("Usage : restaurer.js --fichier <sauvegarde.json> [--remplacer] [--oui]");
  const remplacer = process.argv.includes("--remplacer");
  const url = process.env.DIRECT_URL;
  if (!url) throw new Error("DIRECT_URL n'est pas défini (backend/.env).");

  const sauvegarde = lireSauvegarde(await readFile(fichier));
  const lignes = Object.values(sauvegarde.tables).reduce((n, t) => n + t.length, 0);
  const cible = new URL(url);
  console.log(`Sauvegarde du ${sauvegarde.genereeLe} : ${Object.keys(sauvegarde.tables).length} tables, ${lignes} lignes (schéma ${sauvegarde.schema}).`);
  console.log(`Base visée : ${cible.hostname}:${cible.port || 5432}${cible.pathname}`);
  if (remplacer) console.log("ATTENTION : toutes les données actuelles de cette base seront effacées, et chacun devra se reconnecter.");

  if (!process.argv.includes("--oui")) {
    const rl = createInterface({ input: process.stdin, output: process.stdout });
    const reponse = await rl.question("Tapez RESTAURER pour continuer : ");
    rl.close();
    if (reponse.trim() !== "RESTAURER") throw new Error("Restauration annulée.");
  }

  const dataSource = new DataSource({ type: "postgres", url, ssl: sslPourUrl(url), synchronize: false });
  await dataSource.initialize();
  try {
    const resultat = await restaurer(dataSource, sauvegarde, { remplacer });
    for (const [table, n] of Object.entries(resultat.parTable)) console.log(`  ${table.padEnd(32)} ${n}`);
    console.log(`✓ Restauration terminée : ${resultat.tables} tables, ${resultat.lignes} lignes.`);
  } finally {
    await dataSource.destroy();
  }
}

main().catch((erreur) => {
  console.error(erreur instanceof Error ? erreur.message : erreur);
  process.exit(1);
});
