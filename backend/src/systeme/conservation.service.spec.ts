import { ConservationService, DUREE_CONSERVATION_JOURS, PURGES } from "./conservation.service.js";

type Piece = { id: string; chemin: string };

/** Base simulée : seules les pièces sont tenues en mémoire ; les autres purges renvoient un nombre fixé. */
function service(o: { pieces?: Piece[]; fichiersEnEchec?: string[]; nombres?: Partial<Record<string, number>>; enPanne?: string[] } = {}) {
  const pieces = [...(o.pieces ?? [])];
  const requetes: { sql: string; params: unknown[] }[] = [];
  const dataSource = {
    query: async (sql: string, params: unknown[] = []) => {
      requetes.push({ sql, params });
      for (const table of o.enPanne ?? []) if (sql.includes(`"${table}"`) && !sql.startsWith("SELECT")) throw new Error(`panne sur ${table}`);
      if (sql.startsWith("SELECT") && sql.includes(`"pieces_justificatif"`)) {
        const [, limite, decalage] = params as [Date, number, number];
        return [...pieces].sort((a, b) => a.id.localeCompare(b.id)).slice(decalage, decalage + limite);
      }
      if (sql.startsWith(`DELETE FROM "pieces_justificatif"`)) {
        const ids = params[0] as string[];
        const avant = pieces.length;
        for (const id of ids) pieces.splice(pieces.findIndex((p) => p.id === id), 1);
        return [[], avant - pieces.length];
      }
      for (const table of ["presences", "envois_sms", "avis", "appareils_connus"]) {
        if (sql.includes(`"${table}"`)) return [[], o.nombres?.[table] ?? 0];
      }
      throw new Error(`requête inattendue : ${sql}`);
    },
  };
  const supprimes: string[] = [];
  const stockage = {
    enregistrer: async () => undefined,
    lire: async () => null,
    supprimer: async (chemin: string) => {
      if (o.fichiersEnEchec?.includes(chemin)) throw new Error("stockage injoignable");
      supprimes.push(chemin);
    },
  };
  const notes: { auteur: unknown; action: string; cible: string | null; details: string | null }[] = [];
  const journal = { noter: async (auteur: unknown, action: string, cible: string | null, details: string | null) => void notes.push({ auteur, action, cible, details }) };
  const svc = new ConservationService(dataSource as never, journal as never, stockage as never);
  return { svc, pieces, requetes, supprimes, notes };
}

const lesPieces = (n: number): Piece[] => Array.from({ length: n }, (_, i) => ({ id: `pj_${String(i).padStart(4, "0")}`, chemin: `justificatifs/${i}.pdf` }));
const a = (heure: number) => {
  const d = new Date();
  d.setHours(heure, 0, 0, 0);
  return d;
};

describe("Purge des données de plus d'un an (loi n° 29-2019, mémoire 1.1.6)", () => {
  it("purge tout ce qui a plus de 365 jours et trace chaque purge au journal, au nom du système", async () => {
    const { svc, requetes, supprimes, notes } = service({ pieces: lesPieces(2), nombres: { presences: 40, envois_sms: 12, avis: 7, appareils_connus: 0 } });
    const maintenant = new Date("2027-12-23T03:00:00Z");
    const bilan = await svc.purger(maintenant);

    expect(bilan.limite.toISOString()).toBe(new Date(maintenant.getTime() - DUREE_CONSERVATION_JOURS * 86_400_000).toISOString());
    expect(bilan.lignes).toEqual({ pieces: 2, presences: 40, sms: 12, avis: 7, appareils: 0 });
    expect(bilan.echecs).toEqual({});
    expect(supprimes).toEqual(["justificatifs/0.pdf", "justificatifs/1.pdf"]);
    // Toutes les requêtes portent la même date limite.
    for (const r of requetes.filter((r) => !r.sql.startsWith(`DELETE FROM "pieces_justificatif"`))) expect(r.params[0]).toEqual(bilan.limite);
    // Une purge sans ligne n'encombre pas le journal.
    expect(notes).toEqual([
      { auteur: null, action: "donnees_purgees", cible: PURGES.pieces, details: "2 ligne(s) de plus de 365 jours" },
      { auteur: null, action: "donnees_purgees", cible: PURGES.presences, details: "40 ligne(s) de plus de 365 jours" },
      { auteur: null, action: "donnees_purgees", cible: PURGES.sms, details: "12 ligne(s) de plus de 365 jours" },
      { auteur: null, action: "donnees_purgees", cible: PURGES.avis, details: "7 ligne(s) de plus de 365 jours" },
    ]);
  });

  it("garde la présence : efface position, appareil, heure du téléphone et motifs, sans supprimer la ligne", async () => {
    const { svc, requetes } = service();
    await svc.purger();
    const sql = requetes.find((r) => r.sql.includes(`"presences"`) && !r.sql.includes("pieces_justificatif"))!.sql;
    expect(sql).toMatch(/^UPDATE "presences" SET/);
    for (const colonne of ["latPointage", "lngPointage", "precisionPointage", "identifiantAppareilPointage", "horodatageScanClient", "motifJustificatif", "motifRefusJustificatif"]) {
      expect(sql).toContain(`"${colonne}" = NULL`);
    }
    expect(sql).not.toContain(`"statut" =`);
  });

  it("ne touche jamais au journal des actions, protégé par son déclencheur", async () => {
    const { svc, requetes } = service({ pieces: lesPieces(3) });
    await svc.purger();
    expect(requetes.some((r) => r.sql.includes("journal_actions"))).toBe(false);
  });

  it("supprime le fichier avant la ligne ; un fichier non supprimé garde sa ligne pour le passage suivant", async () => {
    const { svc, pieces, notes } = service({ pieces: lesPieces(450), fichiersEnEchec: ["justificatifs/7.pdf", "justificatifs/300.pdf"] });
    const bilan = await svc.purger();
    expect(bilan.lignes.pieces).toBe(448);
    expect(pieces.map((p) => p.chemin)).toEqual(["justificatifs/7.pdf", "justificatifs/300.pdf"]);
    expect(bilan.echecs.pieces).toContain("2 fichier(s) non supprimé(s)");
    expect(notes[0]).toEqual({ auteur: null, action: "donnees_purgees", cible: PURGES.pieces, details: "448 pièce(s) supprimée(s), 2 fichier(s) non supprimé(s), nouvel essai au prochain passage" });
    // Les autres purges ont eu lieu quand même.
    expect(bilan.lignes.sms).toBe(0);
  });

  it("une purge en erreur n'empêche pas les autres et l'erreur est inscrite au journal", async () => {
    const { svc, notes } = service({ enPanne: ["envois_sms"], nombres: { presences: 3, avis: 1 } });
    const bilan = await svc.purger();
    expect(bilan.echecs).toEqual({ sms: "panne sur envois_sms" });
    expect(bilan.lignes).toEqual({ pieces: 0, presences: 3, avis: 1, appareils: 0 });
    expect(notes).toContainEqual({ auteur: null, action: "purge_donnees_echouee", cible: PURGES.sms, details: "panne sur envois_sms" });
    expect(notes).toContainEqual({ auteur: null, action: "donnees_purgees", cible: PURGES.avis, details: "1 ligne(s) de plus de 365 jours" });
  });

  it("passe une fois par jour, à partir de 3 h ; un passage en échec est retenté", async () => {
    expect(await service().svc.purgerSiNecessaire(a(2))).toBeNull();

    const { svc } = service();
    expect(await svc.purgerSiNecessaire(a(3))).not.toBeNull();
    expect(await svc.purgerSiNecessaire(a(4))).toBeNull();

    const enPanne = service({ enPanne: ["avis"] }).svc;
    expect(await enPanne.purgerSiNecessaire(a(3))).not.toBeNull();
    expect(await enPanne.purgerSiNecessaire(a(4))).not.toBeNull();
  });
});
