import "dotenv/config";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { DataSource } from "typeorm";
import { SequenceEntity } from "../entities/sequence.entity.js";
import { SequenceService } from "./sequence.service.js";
import { sslPourUrl } from "../../database/ssl.js";

/**
 * Contre un vrai Postgres (docker-compose.test.yml en local, service Postgres en CI — JAMAIS Supabase, voir
 * le plan de migration). Prouve ce que le fichier JSON ne pouvait garantir qu'accidentellement (écritures
 * sérialisées dans un seul process) : des appels concurrents à `prochaineValeur` sur la MÊME clé ne produisent
 * jamais deux fois la même valeur, même en lançant les transactions en parallèle.
 */
describe("SequenceService — concurrence réelle", () => {
  let dataSource: DataSource;
  const service = new SequenceService();
  const cle = `test_${Date.now()}`;

  beforeAll(async () => {
    const url = process.env.DATABASE_URL;
    if (!url) throw new Error("DATABASE_URL manquant : lancez ce test avec docker-compose.test.yml (voir README).");
    dataSource = new DataSource({ type: "postgres", url, ssl: sslPourUrl(url), entities: [SequenceEntity], synchronize: true });
    await dataSource.initialize();
  });

  afterAll(async () => {
    await dataSource.getRepository(SequenceEntity).delete({ key: cle });
    await dataSource.destroy();
  });

  it("distribue des valeurs uniques et consécutives sous 20 transactions concurrentes", async () => {
    const N = 20;
    const valeurs = await Promise.all(
      Array.from({ length: N }, () => dataSource.transaction((manager) => service.prochaineValeur(manager, cle))),
    );

    expect(new Set(valeurs).size).toBe(N); // aucune valeur répétée
    expect([...valeurs].sort((a, b) => a - b)).toEqual(Array.from({ length: N }, (_, i) => i + 1));
  });
});
