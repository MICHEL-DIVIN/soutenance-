import { rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { TestProject } from "vitest/node";
import { ouvrirBase, photographier, remettre, type EtatBase } from "./utils/etat-base.js";

declare module "vitest" {
  export interface ProvidedContext {
    fichierEtatBase: string;
  }
}

/** Clé du verrou consultatif qui réserve la base de test à une seule suite e2e à la fois. */
const VERROU_SUITE_E2E = 7_310_452_019;

/**
 * Une fois pour toute la suite e2e :
 *   - réserve la base : deux suites lancées en même temps sur la même base (deux terminaux, deux copies du dépôt)
 *     se vident mutuellement les tables et échouent au hasard. La seconde s'arrête aussitôt, avec ce message ;
 *   - photographie la base avant le premier fichier, puis la remet dans cet état après le dernier. Chaque fichier
 *     repart de cette photographie (voir `preparation-fichier.e2e.ts`), même si le précédent s'est arrêté avant
 *     son nettoyage.
 */
export default async function preparer(project: TestProject) {
  const verrou = await ouvrirBase();
  const [{ obtenu }] = (await verrou.query(`SELECT pg_try_advisory_lock($1) AS obtenu`, [VERROU_SUITE_E2E])) as { obtenu: boolean }[];
  if (!obtenu) {
    await verrou.destroy();
    throw new Error("La base de test est déjà utilisée par une autre suite e2e : attendez sa fin ou utilisez une autre base (DATABASE_URL).");
  }

  let etat: EtatBase;
  try {
    etat = await photographier(verrou);
  } catch (erreur) {
    await verrou.destroy();
    throw erreur;
  }
  const fichier = join(tmpdir(), `ciras-e2e-etat-${process.pid}-${Date.now()}.json`);
  writeFileSync(fichier, JSON.stringify(etat));
  project.provide("fichierEtatBase", fichier);

  return async () => {
    try {
      await remettre(verrou, etat);
    } finally {
      // Fermer la connexion libère aussi le verrou.
      await verrou.destroy();
      rmSync(fichier, { force: true });
    }
  };
}
