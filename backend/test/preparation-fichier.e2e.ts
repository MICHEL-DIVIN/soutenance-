import { readFileSync } from "node:fs";
import { beforeAll, inject } from "vitest";
import { ouvrirBase, remettre, type EtatBase } from "./utils/etat-base.js";

/**
 * Avant chaque fichier e2e : la base repart de l'état pris au lancement de la suite. Le nettoyage en `afterAll`
 * de chaque fichier ne suffit pas : si un fichier s'arrête avant (processus interrompu, délai dépassé), ses
 * données restent, et une année académique oubliée fait échouer en 409 (années qui se chevauchent) tous les
 * fichiers suivants.
 */
beforeAll(async () => {
  const etat = JSON.parse(readFileSync(inject("fichierEtatBase"), "utf-8")) as EtatBase;
  const ds = await ouvrirBase();
  try {
    await remettre(ds, etat);
  } finally {
    await ds.destroy();
  }
}, 60_000);
