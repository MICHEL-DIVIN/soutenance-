import type { DataSource, EntityManager } from "typeorm";
import { dechiffrerOctets } from "../common/util/chiffrement.js";
import { genererId } from "../common/util/id-generator.js";
import { TABLES_NON_SAUVEGARDEES } from "../systeme/systeme.service.js";

/** Contenu d'une sauvegarde eduKa (CU48, RG45) : la version du schéma et toutes les lignes, table par table. */
export type Sauvegarde = { application: string; genereeLe: string; schema: string; tables: Record<string, Record<string, unknown>[]> };

export type ResultatRestauration = { tables: number; lignes: number; parTable: Record<string, number> };

/**
 * Lit un fichier de sauvegarde : le JSON téléchargé depuis la page Sauvegarde, ou le fichier brut récupéré
 * dans le stockage (chiffré en AES-256-GCM, déchiffré ici avec CIRAS_CLE_CHIFFREMENT).
 */
export function lireSauvegarde(octets: Buffer): Sauvegarde {
  const brut = octets.toString("utf-8").trimStart();
  let texte = brut;
  if (!brut.startsWith("{")) {
    try {
      texte = dechiffrerOctets(octets).toString("utf-8");
    } catch {
      throw new Error("Fichier illisible : ni un JSON de sauvegarde, ni un fichier chiffré avec la clé CIRAS_CLE_CHIFFREMENT de ce serveur.");
    }
  }
  const sauvegarde = JSON.parse(texte) as Sauvegarde;
  if (sauvegarde?.application !== "eduKa" || typeof sauvegarde.tables !== "object" || typeof sauvegarde.schema !== "string") {
    throw new Error("Ce fichier n'est pas une sauvegarde eduKa.");
  }
  return sauvegarde;
}

type Colonne = { table_name: string; column_name: string; data_type: string; is_nullable: "YES" | "NO" };
type CleEtrangere = { de: string; vers: string; colonnes: string[] };

const q = (nom: string) => `"${nom.replace(/"/g, '""')}"`;
const deuxChiffres = (n: number) => String(n).padStart(2, "0");

/**
 * Les dates et heures sans fuseau ont été écrites dans le fichier comme des instants (le pilote les lit à
 * l'heure du serveur, CIRAS_FUSEAU) : on les remet dans leur forme d'origine, à la même heure locale.
 */
function remettreEnForme(valeur: unknown, type: string): unknown {
  if (typeof valeur !== "string" || !valeur.includes("T")) return valeur;
  const d = new Date(valeur);
  if (Number.isNaN(d.getTime())) return valeur;
  const jour = `${d.getFullYear()}-${deuxChiffres(d.getMonth() + 1)}-${deuxChiffres(d.getDate())}`;
  if (type === "date") return jour;
  return `${jour} ${deuxChiffres(d.getHours())}:${deuxChiffres(d.getMinutes())}:${deuxChiffres(d.getSeconds())}.${String(d.getMilliseconds()).padStart(3, "0")}`;
}

/**
 * Ordre d'insertion qui respecte les clés étrangères. Une référence d'une table vers elle-même, ou un cycle
 * entre tables, est posée en deux temps : la ligne est insérée avec la colonne vide, puis la colonne est
 * remplie une fois toutes les lignes en place.
 */
function ordonner(tables: string[], fks: CleEtrangere[], nullable: (t: string, c: string) => boolean) {
  const differees = new Map<string, Set<string>>();
  const differer = (t: string, colonnes: string[]) => {
    for (const c of colonnes) {
      if (!nullable(t, c)) throw new Error(`La colonne ${t}.${c} référence une table restaurée plus tard et ne peut pas être vide : restauration impossible.`);
      differees.set(t, (differees.get(t) ?? new Set()).add(c));
    }
  };
  for (const f of fks) if (f.de === f.vers && tables.includes(f.de)) differer(f.de, f.colonnes);

  const bloquantes = (t: string, restants: Set<string>) =>
    fks.filter((f) => f.de === t && f.vers !== t && restants.has(f.vers) && !f.colonnes.every((c) => differees.get(t)?.has(c)));
  const restants = new Set(tables);
  const ordre: string[] = [];
  while (restants.size > 0) {
    const prete = [...restants].find((t) => bloquantes(t, restants).length === 0);
    if (prete) {
      ordre.push(prete);
      restants.delete(prete);
      continue;
    }
    const cassable = [...restants].find((t) => bloquantes(t, restants).every((f) => f.colonnes.every((c) => nullable(t, c))));
    if (!cassable) throw new Error(`Dépendances circulaires impossibles à résoudre entre : ${[...restants].join(", ")}.`);
    for (const f of bloquantes(cassable, restants)) differer(cassable, f.colonnes);
  }
  return { ordre, differees };
}

async function inserer(m: EntityManager, table: string, lignes: Record<string, unknown>[]): Promise<void> {
  for (let i = 0; i < lignes.length; i += 500) {
    await m.query(`INSERT INTO ${q(table)} SELECT * FROM jsonb_populate_recordset(NULL::${q(table)}, $1::jsonb)`, [JSON.stringify(lignes.slice(i, i + 500))]);
  }
}

/**
 * Restaure une sauvegarde dans la base, en une seule transaction : au moindre échec, rien n'est modifié.
 * La base doit être à la même version de schéma que la sauvegarde. Si elle contient déjà des données, il faut
 * `remplacer` : toutes les tables sont alors vidées (sessions, codes et jetons compris : chacun se reconnecte).
 */
export async function restaurer(dataSource: DataSource, sauvegarde: Sauvegarde, options: { remplacer: boolean; auteur?: string }): Promise<ResultatRestauration> {
  const migrations = (await dataSource.query(`SELECT to_regclass('public.migrations') IS NOT NULL AS existe`)) as { existe: boolean }[];
  if (!migrations[0]?.existe) throw new Error("La base n'a pas de schéma : lancez d'abord les migrations (npm run migration:run).");
  const [derniere] = (await dataSource.query(`SELECT "name" FROM "migrations" ORDER BY "id" DESC LIMIT 1`)) as { name: string }[];
  if (derniere?.name !== sauvegarde.schema) {
    throw new Error(`Versions différentes : la sauvegarde est au schéma ${sauvegarde.schema}, la base à ${derniere?.name ?? "aucun"}. Amenez la base à la même version avant de restaurer.`);
  }

  const tablesBase = ((await dataSource.query(`SELECT tablename FROM pg_tables WHERE schemaname = 'public'`)) as { tablename: string }[]).map((t) => t.tablename);
  const aRestaurer = Object.keys(sauvegarde.tables);
  const inconnues = aRestaurer.filter((t) => !tablesBase.includes(t) || TABLES_NON_SAUVEGARDEES.includes(t));
  if (inconnues.length) throw new Error(`Tables inattendues dans la sauvegarde : ${inconnues.join(", ")}.`);
  const manquantes = tablesBase.filter((t) => !TABLES_NON_SAUVEGARDEES.includes(t) && !aRestaurer.includes(t));
  if (manquantes.length) throw new Error(`Sauvegarde incomplète, il manque : ${manquantes.join(", ")}.`);

  return dataSource.transaction(async (m) => {
    const aVider = tablesBase.filter((t) => t !== "migrations");
    const nonVides: string[] = [];
    for (const t of aVider) {
      const [{ existe }] = (await m.query(`SELECT EXISTS (SELECT 1 FROM ${q(t)}) AS existe`)) as { existe: boolean }[];
      if (existe) nonVides.push(t);
    }
    if (nonVides.length && !options.remplacer) {
      throw new Error(`La base contient déjà des données (${nonVides.join(", ")}). Relancez avec --remplacer pour les effacer et les remplacer par la sauvegarde.`);
    }
    // TRUNCATE ne déclenche pas le verrou ligne à ligne du journal (RG41) : seul ce geste explicite peut le vider.
    if (nonVides.length) await m.query(`TRUNCATE ${aVider.map(q).join(", ")}`);

    const colonnes = (await m.query(
      `SELECT table_name, column_name, data_type, is_nullable FROM information_schema.columns WHERE table_schema = 'public'`,
    )) as Colonne[];
    const info = (t: string, c: string) => colonnes.find((x) => x.table_name === t && x.column_name === c);
    const fks = (
      (await m.query(
        `SELECT c.conrelid::regclass::text AS de, c.confrelid::regclass::text AS vers, array_agg(a.attname::text ORDER BY k.n) AS colonnes
           FROM pg_constraint c
           CROSS JOIN LATERAL unnest(c.conkey) WITH ORDINALITY AS k(num, n)
           JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = k.num
          WHERE c.contype = 'f' AND c.connamespace = 'public'::regnamespace
          GROUP BY c.oid, c.conrelid, c.confrelid`,
      )) as CleEtrangere[]
    ).map((f) => ({ ...f, de: f.de.replace(/"/g, ""), vers: f.vers.replace(/"/g, "") }));
    const { ordre, differees } = ordonner(aRestaurer, fks, (t, c) => info(t, c)?.is_nullable === "YES");

    const parTable: Record<string, number> = {};
    for (const table of ordre) {
      const sansFuseau = colonnes.filter((c) => c.table_name === table && (c.data_type === "date" || c.data_type === "timestamp without time zone"));
      const reportees = differees.get(table);
      const lignes = sauvegarde.tables[table].map((ligne) => {
        const copie = { ...ligne };
        for (const c of sansFuseau) copie[c.column_name] = remettreEnForme(copie[c.column_name], c.data_type);
        if (reportees) for (const c of reportees) copie[c] = null;
        return copie;
      });
      await inserer(m, table, lignes);
      parTable[table] = lignes.length;
    }

    for (const [table, cols] of differees) {
      if (table === "journal_actions") throw new Error("Le journal des actions ne peut pas être restauré en deux temps.");
      const cles = ((await m.query(
        `SELECT a.attname::text AS nom FROM pg_index i JOIN pg_attribute a ON a.attrelid = i.indrelid AND a.attnum = ANY(i.indkey) WHERE i.indrelid = $1::regclass AND i.indisprimary`,
        [q(table)],
      )) as { nom: string }[]).map((x) => x.nom);
      const aCompleter = sauvegarde.tables[table].filter((l) => [...cols].some((c) => l[c] !== null && l[c] !== undefined));
      for (let i = 0; i < aCompleter.length; i += 500) {
        await m.query(
          `UPDATE ${q(table)} AS x SET ${[...cols].map((c) => `${q(c)} = v.${q(c)}`).join(", ")}
             FROM jsonb_populate_recordset(NULL::${q(table)}, $1::jsonb) AS v
            WHERE ${cles.map((k) => `x.${q(k)} = v.${q(k)}`).join(" AND ")}`,
          [JSON.stringify(aCompleter.slice(i, i + 500))],
        );
      }
    }

    for (const table of ordre) {
      const [{ n }] = (await m.query(`SELECT count(*)::int AS n FROM ${q(table)}`)) as { n: number }[];
      if (n !== parTable[table]) throw new Error(`Table ${table} : ${n} lignes en base au lieu de ${parTable[table]}.`);
    }
    const lignes = Object.values(parTable).reduce((a, b) => a + b, 0);
    await m.query(`INSERT INTO "journal_actions" ("id", "auteur", "action", "cible", "details") VALUES ($1, $2, 'sauvegarde_restauree', $3, $4)`, [
      genererId("jrn"),
      options.auteur ?? "script de restauration",
      sauvegarde.genereeLe?.slice(0, 10) ?? null,
      `${ordre.length} tables, ${lignes} lignes`,
    ]);
    return { tables: ordre.length, lignes, parTable };
  });
}
