import { describe, expect, it, vi } from "vitest";
import { PointageService } from "./pointage.service.js";
import { combinerDateHeure, seanceEncoreAVenir } from "../regles.js";

/** Requête construite (createQueryBuilder) : chaque maillon renvoie la même chaîne, la fin renvoie `resultat`. */
function chaine(resultat: unknown[]) {
  const qb: Record<string, unknown> = {};
  for (const m of ["innerJoin", "where", "andWhere", "select", "addSelect", "distinct"]) qb[m] = vi.fn(() => qb);
  qb.getMany = vi.fn().mockResolvedValue(resultat);
  qb.getRawMany = vi.fn().mockResolvedValue(resultat);
  return qb;
}

const AUJOURDHUI = "2026-12-23";
const CLASSE = "cla_1";

/**
 * Scénario du bogue : l'étudiant a manqué deux séances le matin (la 1ʳᵉ a prévenu ses parents tout de suite, la
 * 2ᵉ est restée en attente du récapitulatif de fin de journée), puis il est PRÉSENT à la dernière séance du
 * jour. Sa clôture ne crée aucune absence pour lui : avant la correction, le récapitulatif n'était jamais envoyé.
 */
function scenario() {
  const derniere = {
    id: "sea_3",
    date: AUJOURDHUI,
    heureDebut: "14:00",
    heureFin: "16:00",
    statut: "en_cours",
    remplacantId: null,
    horodatageCloture: null,
    emploiDuTemps: { classeAnneeId: CLASSE, enseignantId: "ens_1", classeAnnee: { id: CLASSE, anneeId: "ann_1" } },
  };
  const enAttente = { id: "pre_2", etudiantId: "etu_1", statut: "absent", parentNotifie: false, seance: { date: AUJOURDHUI, heureDebut: "10:00", heureFin: "12:00" } };

  const seances = {
    findOne: vi.fn().mockResolvedValue(derniere),
    save: vi.fn(async (s: unknown) => s),
    // Plus aucune séance prévue ou en cours pour la classe aujourd'hui (la dernière vient d'être clôturée).
    createQueryBuilder: vi.fn(() => chaine([])),
  };
  const presences = {
    find: vi.fn(async (options: { where: { seanceId?: string; etudiantId?: string } }) =>
      options.where.seanceId ? [{ etudiantId: "etu_1" }] /* présent à la dernière séance */ : [enAttente],
    ),
    save: vi.fn(async (p: unknown) => p),
    createQueryBuilder: vi.fn(() => chaine([enAttente])),
  };
  const etudiants = { find: vi.fn().mockResolvedValue([{ id: "etu_1", prenom: "Awa", nom: "Mabiala", parents: [{ contact: "+242060000000" }] }]) };
  const inscriptions = { etudiantsInscrits: vi.fn().mockResolvedValue(["etu_1"]) };
  const sms = { envoyer: vi.fn().mockResolvedValue(undefined) };
  const avis = { clotureAutomatique: vi.fn(), absenceEnregistree: vi.fn() };
  const sessions = { ajusterExpiration: vi.fn() };

  const service = new PointageService(
    seances as never,
    presences as never,
    etudiants as never,
    inscriptions as never,
    sms as never,
    {} as never,
    {} as never,
    avis as never,
    sessions as never,
    {} as never,
  );
  return { service, sms, presences, enAttente, seances };
}

describe("PointageService : récapitulatif des absences aux parents (CU19)", () => {
  it("envoie l'absence en attente quand l'étudiant est présent à la dernière séance du jour", async () => {
    const { service, sms, enAttente } = scenario();
    const resultat = await service.cloturer("sea_3", "ens_1");

    expect(resultat.absencesCreees).toBe(0);
    expect(sms.envoyer).toHaveBeenCalledTimes(1);
    const [contact, message, objet, etudiantId] = sms.envoyer.mock.calls[0];
    expect(contact).toBe("+242060000000");
    expect(message).toContain("10:00");
    expect(objet).toBe("absence");
    expect(etudiantId).toBe("etu_1");
    expect(enAttente.parentNotifie).toBe(true);
  });

  it("attend encore s'il reste une séance à venir dans la journée", async () => {
    const { service, sms, seances, enAttente } = scenario();
    const plusTard = { id: "sea_4", statut: "prevue", date: "2999-01-01", heureFin: "18:00" };
    seances.createQueryBuilder.mockImplementation(() => chaine([plusTard]));

    await service.cloturer("sea_3", "ens_1");

    expect(sms.envoyer).not.toHaveBeenCalled();
    expect(enAttente.parentNotifie).toBe(false);
  });

  it("ne se laisse pas retenir par une séance prévue jamais démarrée dont l'heure est passée", async () => {
    const { service, sms, seances } = scenario();
    const nonAssuree = { id: "sea_0", statut: "prevue", date: "2000-01-01", heureFin: "08:00" };
    seances.createQueryBuilder.mockImplementation(() => chaine([nonAssuree]));

    expect(await service.envoyerRecapitulatifsEnAttente(CLASSE, AUJOURDHUI)).toBe(1);
    expect(sms.envoyer).toHaveBeenCalledTimes(1);
  });
});

describe("seanceEncoreAVenir", () => {
  const maintenant = combinerDateHeure("2026-12-23", "12:00");
  it("une séance en cours retient le récapitulatif", () => {
    expect(seanceEncoreAVenir({ statut: "en_cours", date: "2026-12-23", heureFin: "10:00" }, maintenant)).toBe(true);
  });
  it("une séance prévue plus tard dans la journée le retient", () => {
    expect(seanceEncoreAVenir({ statut: "prevue", date: "2026-12-23", heureFin: "16:00" }, maintenant)).toBe(true);
  });
  it("une séance prévue dont l'heure de fin est passée (non assurée) ne le retient pas", () => {
    expect(seanceEncoreAVenir({ statut: "prevue", date: "2026-12-23", heureFin: "11:00" }, maintenant)).toBe(false);
  });
  it.each(["effectuee", "annulee"])("une séance %s ne le retient pas", (statut) => {
    expect(seanceEncoreAVenir({ statut, date: "2026-12-23", heureFin: "16:00" }, maintenant)).toBe(false);
  });
});
