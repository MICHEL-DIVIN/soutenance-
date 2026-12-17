import { SystemeService } from "./systeme.service.js";
import { aujourdhui, ajouterJours } from "../common/util/dates.js";

/** Base simulée : quelques tables, et le journal comme registre des sauvegardes automatiques. */
function service(datesDejaSauvegardees: string[] = []) {
  const journal: { cible: string; date: Date; details: string | null }[] = [...datesDejaSauvegardees].map((d) => ({ cible: d, date: new Date(`${d}T03:00:00`), details: "ancienne" }));
  const fichiers = new Map<string, Buffer>(datesDejaSauvegardees.map((d) => [`sauvegardes/eduka-${d}.json`, Buffer.from("{}")]));
  const supprimes: string[] = [];
  const dataSource = {
    query: async (sql: string, params: unknown[] = []) => {
      if (sql.includes("pg_tables")) return [{ tablename: "classes" }, { tablename: "sessions" }, { tablename: "migrations" }];
      if (sql.includes(`FROM "migrations"`)) return [{ name: "SystemeAdministration1791590400000" }];
      if (sql.startsWith(`SELECT * FROM "classes"`)) return [{ id: "cls_1" }, { id: "cls_2" }];
      const tri = [...journal].sort((a, b) => b.cible.localeCompare(a.cible));
      if (sql.startsWith(`UPDATE "envois_sms"`)) return [[], 3];
      if (sql.includes("DISTINCT ON")) return tri.slice(0, params[0] as number);
      if (sql.includes("DISTINCT")) return tri.slice(params[1] as number, (params[1] as number) + (params[0] as number)).map((l) => ({ cible: l.cible }));
      throw new Error(`requête inattendue : ${sql}`);
    },
  };
  const stockage = {
    enregistrer: async (chemin: string, contenu: Buffer) => void fichiers.set(chemin, contenu),
    lire: async (chemin: string) => (fichiers.has(chemin) ? { contenu: fichiers.get(chemin)!, contentType: "application/json" } : null),
    supprimer: async (chemin: string) => {
      supprimes.push(chemin);
      fichiers.delete(chemin);
    },
  };
  const notes: { action: string; cible: string | null; details: string | null }[] = [];
  const journalService = {
    noter: async (_auteur: unknown, action: string, cible: string | null, details: string | null) => {
      notes.push({ action, cible, details });
      if (action === "sauvegarde_automatique" && cible) journal.push({ cible, date: new Date(), details });
    },
  };
  const svc = new SystemeService(dataSource as never, {} as never, {} as never, journalService as never, stockage as never);
  return { svc, fichiers, supprimes, notes };
}

const a3h = () => {
  const d = new Date();
  d.setHours(3, 0, 0, 0);
  return d;
};

describe("Sauvegarde automatique quotidienne (RG45)", () => {
  it("rien avant 2 h", async () => {
    const { svc, fichiers } = service();
    const nuit = new Date();
    nuit.setHours(1, 30, 0, 0);
    expect(await svc.sauvegardeAutomatique(nuit)).toBe("trop_tot");
    expect(fichiers.size).toBe(0);
  });

  it("dépose la sauvegarde du jour hors de la base, sans sessions ni migrations, et la note au journal", async () => {
    const { svc, fichiers, notes } = service();
    expect(await svc.sauvegardeAutomatique(a3h())).toBe("faite");
    const contenu = JSON.parse(fichiers.get(`sauvegardes/eduka-${aujourdhui()}.json`)!.toString("utf-8")) as { tables: Record<string, unknown[]> };
    expect(Object.keys(contenu.tables)).toEqual(["classes"]);
    expect(notes).toEqual([{ action: "sauvegarde_automatique", cible: aujourdhui(), details: "1 tables, 2 lignes" }]);
  });

  it("une seule fois par jour", async () => {
    const { svc, fichiers } = service([aujourdhui()]);
    expect(await svc.sauvegardeAutomatique(a3h())).toBe("deja_faite");
    expect(fichiers.size).toBe(1);
  });

  it("garde les 14 plus récentes et supprime les plus anciennes", async () => {
    const anciennes = Array.from({ length: 15 }, (_, i) => ajouterJours(aujourdhui(), -(i + 1)));
    const { svc, supprimes } = service(anciennes);
    await svc.sauvegardeAutomatique(a3h());
    expect(supprimes).toEqual([`sauvegardes/eduka-${anciennes[13]}.json`, `sauvegardes/eduka-${anciennes[14]}.json`]);
    const liste = await svc.sauvegardesAutomatiques();
    expect(liste).toHaveLength(14);
    expect(liste[0].date).toBe(aujourdhui());
  });

  it("télécharge une sauvegarde conservée, refuse une date inconnue ou invalide", async () => {
    const hier = ajouterJours(aujourdhui(), -1);
    const { svc, notes } = service([hier]);
    const { nomFichier, contenu } = await svc.telechargerSauvegardeAutomatique(hier, null);
    expect(nomFichier).toBe(`eduka-sauvegarde-${hier}.json`);
    expect(contenu.toString("utf-8")).toBe("{}");
    expect(notes.at(-1)).toMatchObject({ action: "sauvegarde_telechargee", details: `sauvegarde automatique du ${hier}` });
    await expect(svc.telechargerSauvegardeAutomatique("2020-01-01", null)).rejects.toMatchObject({ status: 404 });
    await expect(svc.telechargerSauvegardeAutomatique("../etc", null)).rejects.toMatchObject({ status: 404 });
  });

  it("la sauvegarde téléchargée à la main contient les mêmes tables et est notée au journal", async () => {
    const { svc, notes } = service();
    const { nomFichier, contenu } = await svc.sauvegarde(null);
    expect(nomFichier).toMatch(/^eduka-sauvegarde-\d{4}-\d{2}-\d{2}-\d{2}-\d{2}\.json$/);
    expect(Object.keys((JSON.parse(contenu) as { tables: object }).tables)).toEqual(["classes"]);
    expect(notes).toEqual([{ action: "sauvegarde_telechargee", cible: null, details: "1 tables, 2 lignes" }]);
  });

  it("la relance des SMS en attente est notée au journal", async () => {
    const { svc, notes } = service();
    expect(await svc.relancerSms(null)).toEqual({ relances: 3 });
    expect(notes.at(-1)).toMatchObject({ action: "sms_relances", details: "3 SMS en attente relancé(s)" });
  });
});
