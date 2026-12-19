import { Logger } from "@nestjs/common";
import { vi } from "vitest";
import { ACTIONS_JOURNAL, decrireCompte, JournalService, libelleRoleAdministratif } from "./journal.service.js";
import { JournalActionEntity } from "./entities/journal-action.entity.js";

const ADMIN = { id: "usr_admin", identifiant: "ADMIN", nom: "Administrateur", prenom: "CIRAS" };

/** Service avec un journal et des comptes en mémoire ; `panne` fait échouer toute écriture du journal. */
function service(options: { panne?: boolean; lignes?: Partial<JournalActionEntity>[] } = {}) {
  const inscrites: Partial<JournalActionEntity>[] = [];
  const conditions: { sql: string; params: Record<string, unknown> }[] = [];
  const requete = {
    orderBy: () => requete,
    limit: () => requete,
    andWhere: (sql: string, params: Record<string, unknown>) => (conditions.push({ sql, params }), requete),
    getMany: async () => options.lignes ?? [],
  };
  const journal = {
    insert: async (ligne: Partial<JournalActionEntity>) => {
      if (options.panne) throw new Error("base indisponible");
      inscrites.push(ligne);
    },
    createQueryBuilder: () => requete,
  };
  const utilisateurs = {
    findOne: async ({ where: { id } }: { where: { id: string } }) => (id === "usr_ens" ? { identifiant: "ENS01", prenom: "Jean", nom: "Mabiala" } : null),
  };
  return { svc: new JournalService(journal as never, utilisateurs as never), inscrites, conditions };
}

describe("Journal des actions (CU44, RG41)", () => {
  it("nomme les rôles administratifs et les comptes comme l'écran", () => {
    expect(libelleRoleAdministratif("Direction")).toBe("service des affaires pédagogiques");
    expect(libelleRoleAdministratif("Gestionnaire de scolarité")).toBe("service de la scolarité et des examens");
    expect(libelleRoleAdministratif(null)).toBe("aucun");
    expect(decrireCompte(ADMIN)).toBe("ADMIN (CIRAS Administrateur)");
  });

  it("inscrit l'auteur, ou « système » pour l'ordonnanceur", async () => {
    const { svc, inscrites } = service();
    await svc.noter(ADMIN, "compte_suspendu", "ENS01 (Jean Mabiala)");
    await svc.noter(null, "sms_relances", null, "3 SMS");
    expect(inscrites[0]).toMatchObject({ auteurId: "usr_admin", auteur: "ADMIN (CIRAS Administrateur)", action: "compte_suspendu", details: null });
    expect(inscrites[0].id).toMatch(/^jrn/);
    expect(inscrites[1]).toMatchObject({ auteurId: null, auteur: "système", details: "3 SMS" });
  });

  it("une panne du journal ne fait pas échouer l'action déjà faite", async () => {
    const { svc } = service({ panne: true });
    const erreur = vi.spyOn(Logger.prototype, "error").mockImplementation(() => undefined);
    await expect(svc.noter(ADMIN, "parametre_modifie", "campus_rayon")).resolves.toBeUndefined();
    expect(erreur).toHaveBeenCalledOnce();
    erreur.mockRestore();
  });

  it("décrit le compte visé, ou garde son identifiant technique s'il est introuvable", async () => {
    const { svc, inscrites } = service();
    await svc.noterSurCompte(ADMIN, "role_modifie", "usr_ens", "aucun → service des affaires pédagogiques");
    await svc.noterSurCompte(ADMIN, "compte_reactive", "usr_inconnu");
    expect(inscrites.map((l) => l.cible)).toEqual(["ENS01 (Jean Mabiala)", "usr_inconnu"]);
  });

  it("filtre par action connue, dates et texte, et affiche le libellé de l'action", async () => {
    const date = new Date("2026-12-16T10:00:00Z");
    const { svc, conditions } = service({
      lignes: [{ id: "jrn1", date, auteur: "ADMIN (CIRAS Administrateur)", action: "annee_archivee", cible: "2025-2026", details: null }],
    });
    const vue = await svc.lister({ action: "annee_archivee", du: "2026-12-01", au: "2026-12-31", recherche: "  2025 " });
    expect(conditions.map((c) => c.params)).toEqual([{ action: "annee_archivee" }, { du: "2026-12-01" }, { au: "2026-12-31" }, { m: "%2025%" }]);
    expect(vue).toEqual([{ id: "jrn1", date: date.toISOString(), auteur: "ADMIN (CIRAS Administrateur)", action: "annee_archivee", libelle: ACTIONS_JOURNAL.annee_archivee, cible: "2025-2026", details: null }]);

    const sansFiltre = service();
    await sansFiltre.svc.lister({ action: "action_inventee", recherche: "   " });
    expect(sansFiltre.conditions).toEqual([]);
  });
});
