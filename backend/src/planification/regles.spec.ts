import { describe, expect, it } from "vitest";
import { chevauche, compteDansLeVolume, dansValidite, dureeEnHeures, plafonnerAuVolume, datesDesSeances, estNonAssuree, numeroSemestreLmd, pariteSemestreLmd, ueCompatibleAvecClasse, periodeCourante, periodeCouranteOuProchaine, validitesSeRecouvrent } from "./regles.js";

const annees = [
  { id: "a2024", dateDebut: "2024-09-01", dateFin: "2025-07-31" },
  { id: "a2025", dateDebut: "2025-09-01", dateFin: "2026-07-31" },
];

describe("periodeCourante", () => {
  it("retourne la période active", () => {
    expect(periodeCourante(annees, "2025-11-01")?.id).toBe("a2025");
  });

  it("retourne la plus récente période passée quand aucune n'est active", () => {
    expect(periodeCourante(annees, "2026-08-15")?.id).toBe("a2025");
  });

  it("retourne null hors de toute plage sans passé disponible", () => {
    expect(periodeCourante(annees, "2023-01-01")).toBeNull();
  });
});

describe("periodeCouranteOuProchaine", () => {
  const semestres = [
    { id: "s1", dateDebut: "2025-09-01", dateFin: "2026-01-31" },
    { id: "s2", dateDebut: "2026-02-01", dateFin: "2026-07-31" },
  ];

  it("retourne le semestre actif", () => {
    expect(periodeCouranteOuProchaine(semestres, "2025-12-01")?.id).toBe("s1");
  });

  it("retourne le prochain semestre entre deux périodes actives", () => {
    // Aucune période ne couvre le 2026-08-15, mais s2 est déjà passé et rien n'est à venir : repli sur le passé.
    expect(periodeCouranteOuProchaine(semestres, "2026-08-15")?.id).toBe("s2");
  });

  it("retourne le prochain semestre à venir avant toute rentrée", () => {
    expect(periodeCouranteOuProchaine(semestres, "2025-08-01")?.id).toBe("s1");
  });
});

describe("chevauche", () => {
  it("détecte un chevauchement partiel", () => {
    expect(chevauche({ heureDebut: "08:00", heureFin: "10:00" }, { heureDebut: "09:00", heureFin: "11:00" })).toBe(true);
  });

  it("détecte une inclusion complète", () => {
    expect(chevauche({ heureDebut: "08:00", heureFin: "12:00" }, { heureDebut: "09:00", heureFin: "10:00" })).toBe(true);
  });

  it("ne considère pas deux créneaux bord à bord comme en conflit", () => {
    expect(chevauche({ heureDebut: "08:00", heureFin: "10:00" }, { heureDebut: "10:00", heureFin: "12:00" })).toBe(false);
  });

  it("ne détecte aucun chevauchement pour des plages disjointes", () => {
    expect(chevauche({ heureDebut: "08:00", heureFin: "09:00" }, { heureDebut: "14:00", heureFin: "15:00" })).toBe(false);
  });
});

describe("datesDesSeances", () => {
  it("génère une date par semaine sur le jour ciblé, bornes incluses", () => {
    // 2025-09-01 est un lundi ; le semestre se termine le 2025-09-22 (lundi aussi) → 4 lundis.
    const dates = datesDesSeances("lundi", "2025-09-01", "2025-09-22");
    expect(dates).toEqual(["2025-09-01", "2025-09-08", "2025-09-15", "2025-09-22"]);
  });

  it("démarre au premier jour cible même si le semestre commence un autre jour", () => {
    // 2025-09-03 est un mercredi ; le premier vendredi est le 2025-09-05.
    const dates = datesDesSeances("vendredi", "2025-09-03", "2025-09-05");
    expect(dates).toEqual(["2025-09-05"]);
  });

  it("renvoie un tableau vide si aucune occurrence ne tient dans la période", () => {
    expect(datesDesSeances("lundi", "2025-09-02", "2025-09-06")).toEqual([]);
  });

  it("renvoie un tableau vide si les bornes sont inversées", () => {
    expect(datesDesSeances("lundi", "2025-09-22", "2025-09-01")).toEqual([]);
  });
});

describe("numeroSemestreLmd", () => {
  it("dérive S1/S2 pour L1, S3/S4 pour L2, S5/S6 pour L3, S7/S8 pour M1, S9/S10 pour M2", () => {
    expect(numeroSemestreLmd("L1", 1)).toBe(1);
    expect(numeroSemestreLmd("L1", 2)).toBe(2);
    expect(numeroSemestreLmd("L2", 1)).toBe(3);
    expect(numeroSemestreLmd("L2", 2)).toBe(4);
    expect(numeroSemestreLmd("L3", 1)).toBe(5);
    expect(numeroSemestreLmd("L3", 2)).toBe(6);
    expect(numeroSemestreLmd("M1", 1)).toBe(7);
    expect(numeroSemestreLmd("M1", 2)).toBe(8);
    expect(numeroSemestreLmd("M2", 1)).toBe(9);
    expect(numeroSemestreLmd("M2", 2)).toBe(10);
  });
});

describe("ueCompatibleAvecClasse", () => {
  it("accepte une UE de S5 en L3 au 1er semestre, la refuse en L3 au 2e ou en L2", () => {
    expect(ueCompatibleAvecClasse(5, "L3", 1)).toBe(true);
    expect(ueCompatibleAvecClasse(5, "L3", 2)).toBe(false);
    expect(ueCompatibleAvecClasse(5, "L2", 1)).toBe(false);
    expect(ueCompatibleAvecClasse(8, "M1", 2)).toBe(true);
  });
  it("accepte toujours une UE non classée", () => {
    expect(ueCompatibleAvecClasse(null, "L1", 1)).toBe(true);
    expect(ueCompatibleAvecClasse(undefined, "M2", 2)).toBe(true);
  });
});

describe("pariteSemestreLmd", () => {
  it("classe L1/L3/M1 en semestres impairs (S1/S5/S7) et L2/M2 en pairs (S4/S10) selon l'ordre", () => {
    expect(pariteSemestreLmd("L1", 1)).toBe("impairs");
    expect(pariteSemestreLmd("L3", 1)).toBe("impairs");
    expect(pariteSemestreLmd("M1", 1)).toBe("impairs");
    expect(pariteSemestreLmd("L2", 2)).toBe("pairs");
    expect(pariteSemestreLmd("M2", 2)).toBe("pairs");
  });
});

describe("estNonAssuree", () => {
  const seance = { statut: "prevue", date: "2026-12-07", heureFin: "10:00" };
  const a = (h: string) => new Date(2026, 11, 7, Number(h.slice(0, 2)), Number(h.slice(3)));

  it("une séance prévue dont l'heure de fin n'est pas atteinte n'est pas encore non assurée", () => {
    expect(estNonAssuree(seance, a("09:59"))).toBe(false);
  });

  it("devient non assurée à l'heure de fin si personne ne l'a démarrée", () => {
    expect(estNonAssuree(seance, a("10:00"))).toBe(true);
    expect(estNonAssuree(seance, new Date(2026, 11, 9))).toBe(true);
  });

  it.each(["en_cours", "effectuee", "annulee", "reportee"])("une séance %s n'est jamais non assurée", (statut) => {
    expect(estNonAssuree({ ...seance, statut }, new Date(2027, 0, 1))).toBe(false);
  });
});

describe("validité d'un créneau (changement d'enseignant)", () => {
  it("sans bornes, un créneau couvre tout son semestre", () => {
    expect(dansValidite({}, "2026-10-14")).toBe(true);
    expect(validitesSeRecouvrent({}, { valableDu: "2026-11-01" })).toBe(true);
  });

  it("le créneau d'origine s'arrête la veille, le nouveau prend le relais le jour même", () => {
    const ancien = { valableAu: "2026-10-31" };
    const nouveau = { valableDu: "2026-11-01" };
    expect(dansValidite(ancien, "2026-10-31")).toBe(true);
    expect(dansValidite(ancien, "2026-11-01")).toBe(false);
    expect(dansValidite(nouveau, "2026-10-31")).toBe(false);
    expect(dansValidite(nouveau, "2026-11-01")).toBe(true);
    // Même classe, même heure : les deux créneaux ne se gênent pas, leurs périodes se suivent.
    expect(validitesSeRecouvrent(ancien, nouveau)).toBe(false);
  });

  it("deux périodes qui se chevauchent d'un jour se gênent", () => {
    expect(validitesSeRecouvrent({ valableAu: "2026-11-01" }, { valableDu: "2026-11-01" })).toBe(true);
    expect(validitesSeRecouvrent({ valableDu: "2026-09-01", valableAu: "2026-09-30" }, { valableDu: "2026-10-01", valableAu: "2026-12-31" })).toBe(false);
  });
});

describe("plafonnerAuVolume (la génération s'arrête au volume horaire de l'ECUE)", () => {
  const seances = (n: number, heureDebut = "08:00", heureFin = "10:00") =>
    Array.from({ length: n }, (_, i) => ({ date: `2026-10-${String(i + 1).padStart(2, "0")}`, heureDebut, heureFin }));

  it("30 h en séances de 2 h : 15 séances sur les 20 dates du semestre", () => {
    expect(plafonnerAuVolume(seances(20), 0, 30)).toHaveLength(15);
  });

  it("la dernière séance complète le volume (5 h en séances de 2 h : 3 séances)", () => {
    expect(plafonnerAuVolume(seances(10), 0, 5)).toHaveLength(3);
  });

  it("tient compte des heures déjà planifiées et ne génère plus rien une fois le volume couvert", () => {
    expect(plafonnerAuVolume(seances(10), 24, 30)).toHaveLength(3);
    expect(plafonnerAuVolume(seances(10), 30, 30)).toHaveLength(0);
  });

  it("garde les dates les plus proches, quel que soit l'ordre reçu (deux créneaux par semaine)", () => {
    const retenues = plafonnerAuVolume([...seances(4)].reverse(), 0, 4);
    expect(retenues.map((s) => s.date)).toEqual(["2026-10-01", "2026-10-02"]);
  });
});

describe("dureeEnHeures et compteDansLeVolume", () => {
  it("calcule la durée d'une séance en heures", () => {
    expect(dureeEnHeures("08:00", "10:30")).toBe(2.5);
    expect(dureeEnHeures("10:00", "08:00")).toBe(0);
  });

  it("une séance à venir, en cours ou effectuée compte ; annulée, reportée ou non assurée ne compte pas", () => {
    const maintenant = new Date(2026, 9, 15, 12, 0);
    const base = { date: "2026-10-20", heureFin: "10:00" };
    expect(compteDansLeVolume({ ...base, statut: "prevue" }, maintenant)).toBe(true);
    expect(compteDansLeVolume({ ...base, statut: "effectuee" }, maintenant)).toBe(true);
    expect(compteDansLeVolume({ ...base, statut: "annulee" }, maintenant)).toBe(false);
    expect(compteDansLeVolume({ ...base, statut: "reportee" }, maintenant)).toBe(false);
    expect(compteDansLeVolume({ date: "2026-10-01", heureFin: "10:00", statut: "prevue" }, maintenant)).toBe(false);
  });
});
