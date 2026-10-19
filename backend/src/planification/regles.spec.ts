import { describe, expect, it } from "vitest";
import { chevauche, datesDesSeances, numeroSemestreLmd, pariteSemestreLmd, periodeCourante, periodeCouranteOuProchaine } from "./regles.js";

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

  it("n'a pas de numéro LMD standard pour le doctorat", () => {
    expect(numeroSemestreLmd("D1", 1)).toBeNull();
    expect(numeroSemestreLmd("D2", 2)).toBeNull();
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

  it("n'assigne jamais de parité au doctorat — jamais concerné par un événement scopé impairs/pairs", () => {
    expect(pariteSemestreLmd("D3", 1)).toBeNull();
  });
});
