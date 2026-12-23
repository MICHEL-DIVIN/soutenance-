import "dotenv/config";
import { DataSource } from "typeorm";

/**
 * État de la base de test pris au lancement de la suite e2e : pour chaque table non vide (hors `migrations`),
 * ses lignes en JSON produit par PostgreSQL lui-même (dates, octets et nombres repassent tels quels).
 * Après les migrations, seule la table `niveaux` (Licence 1 à Master 2) est remplie.
 */
export type EtatBase = Record<string, string>;

const q = (nom: string) => `"${nom.replace(/"/g, '""')}"`;

/** Connexion directe, sans entités : elle ne dépend pas de l'application, qui n'est pas encore démarrée. */
export async function ouvrirBase(connexions = 1): Promise<DataSource> {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL manquant : la suite e2e doit tourner sur une base de test.");
  return new DataSource({ type: "postgres", url, poolSize: connexions }).initialize();
}

async function tables(ds: DataSource): Promise<string[]> {
  const lignes = (await ds.query(`SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename <> 'migrations' ORDER BY tablename`)) as {
    tablename: string;
  }[];
  return lignes.map((t) => t.tablename);
}

export async function photographier(ds: DataSource): Promise<EtatBase> {
  const etat: EtatBase = {};
  for (const t of await tables(ds)) {
    const [{ lignes }] = (await ds.query(`SELECT jsonb_agg(x)::text AS lignes FROM ${q(t)} x`)) as { lignes: string | null }[];
    if (lignes) etat[t] = lignes;
  }
  return etat;
}

/**
 * Remet la base dans l'état photographié, en une transaction : toutes les tables sont vidées d'un seul TRUNCATE
 * (le verrou ligne à ligne du journal, RG41, ne s'applique pas à ce geste), puis les lignes d'origine sont
 * réinsérées. Les tables qui en référencent une autre encore vide sont reprises au tour suivant.
 */
export async function remettre(ds: DataSource, etat: EtatBase): Promise<void> {
  const toutes = await tables(ds);
  await ds.transaction(async (m) => {
    if (toutes.length) await m.query(`TRUNCATE ${toutes.map(q).join(", ")}`);
    let restantes = Object.keys(etat).filter((t) => toutes.includes(t));
    while (restantes.length) {
      const echouees: string[] = [];
      let derniereErreur: unknown;
      for (const t of restantes) {
        await m.query("SAVEPOINT reinsertion");
        try {
          await m.query(`INSERT INTO ${q(t)} SELECT * FROM jsonb_populate_recordset(NULL::${q(t)}, $1::jsonb)`, [etat[t]]);
          await m.query("RELEASE SAVEPOINT reinsertion");
        } catch (erreur) {
          await m.query("ROLLBACK TO SAVEPOINT reinsertion");
          echouees.push(t);
          derniereErreur = erreur;
        }
      }
      if (echouees.length === restantes.length) throw derniereErreur;
      restantes = echouees;
    }
  });
}
