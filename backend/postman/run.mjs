// Prépare la base de test (migrations + seed) puis exécute toute la collection Postman via Newman, en
// enregistrant les résultats (JSON complet + résumé CLI) dans postman/results/<horodatage>/.
//
// Cible TOUJOURS le Postgres jetable (docker-compose.test.yml), jamais Supabase - l'API doit déjà tourner
// dessus (npm run start:dev avec DATABASE_URL/DIRECT_URL pointés sur localhost:5433) avant de lancer ce script.
import { execSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import pg from "pg";

const ICI = path.dirname(fileURLToPath(import.meta.url));
const RACINE = path.join(ICI, "..");

const URL_TEST = "postgresql://ciras:ciras@localhost:5433/ciras_test";
const envTest = { ...process.env, DATABASE_URL: URL_TEST, DIRECT_URL: URL_TEST };

function executer(commande, env = process.env) {
  console.log(`\n$ ${commande}`);
  execSync(commande, { cwd: RACINE, env, stdio: "inherit" });
}

// Tables métier, enfants avant parents (contraintes FK) - jamais "migrations", qui doit rester intacte.
const TABLES_A_VIDER = [
  "fiches_chapitres", "fiches_de_cours", "presences", "envois_sms", "codes_verification", "sessions",
  "bureaux_de_classe", "inscriptions", "seances", "emplois_du_temps", "chapitres", "ues", "classes",
  "semestres", "annees_academiques", "salles", "departements", "parents_etudiants", "parents", "sequences",
  "utilisateurs",
];

console.log("=== 0. Réinitialisation du Postgres jetable (données des runs précédents) ===");
{
  const { Client } = pg;
  const client = new Client({ connectionString: URL_TEST });
  await client.connect();
  for (const table of TABLES_A_VIDER) {
    await client.query(`TRUNCATE TABLE "${table}" CASCADE`).catch(() => {}); // ignore si la table n'existe pas encore
  }
  await client.end();
  console.log("Base vidée.");
}

console.log("\n=== 1. Migrations sur le Postgres jetable ===");
executer("npm run migration:run", envTest);

console.log("\n=== 2. Comptes de démonstration (idempotent) ===");
executer("npm run seed", envTest);

console.log("\n=== 3. Exécution de la collection Postman (Newman) ===");
const horodatage = new Date().toISOString().replace(/[:.]/g, "-");
const dossierResultats = path.join(ICI, "results", horodatage);
mkdirSync(dossierResultats, { recursive: true });
const rapportJson = path.join(dossierResultats, "resultats.json");

let echec = false;
try {
  executer(
    [
      "npx newman run postman/CIRAS-API.postman_collection.json",
      "-e postman/CIRAS-Local.postman_environment.json",
      "--reporters cli,json",
      `--reporter-json-export "${rapportJson}"`,
    ].join(" "),
  );
} catch {
  // Newman sort en erreur (code non nul) dès qu'une assertion échoue - on veut quand même produire le résumé.
  echec = true;
}

console.log("\n=== 4. Résumé ===");
try {
  const rapport = JSON.parse(await import("node:fs/promises").then((fs) => fs.readFile(rapportJson, "utf-8")));
  const { stats, failures } = rapport.run;
  const resume = {
    horodatage,
    requetes: stats.requests,
    assertions: stats.assertions,
    echecs: failures.map((f) => ({ requete: f.source?.name, erreur: f.error?.message })),
  };
  writeFileSync(path.join(dossierResultats, "resume.json"), JSON.stringify(resume, null, 2));
  console.log(`Requêtes : ${stats.requests.total} (${stats.requests.failed} échouées)`);
  console.log(`Assertions : ${stats.assertions.total} (${stats.assertions.failed} échouées)`);
  if (failures.length > 0) {
    console.log("\nÉchecs :");
    for (const f of resume.echecs) console.log(`  - ${f.requete} : ${f.erreur}`);
  }
} catch (e) {
  console.log("Impossible de lire le rapport JSON :", e.message);
}

console.log(`\nRésultats complets : ${dossierResultats}`);
process.exit(echec ? 1 : 0);
