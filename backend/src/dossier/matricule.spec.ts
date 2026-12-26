import { describe, expect, it } from "vitest";
import { FORMAT_MATRICULE_PERSONNEL, formaterMatricule, formaterMatriculePersonnel, lireMatricule, normaliserIdentifiant, prefixeMatricule } from "./matricule.js";

const rentree2023 = { dateFin: "2024-07-31" };
const rentree2024 = { dateFin: "2025-07-31" };

describe("ancien format des cartes (jeu de démonstration)", () => {
  it("reproduit les cartes d'étudiant : 24LC05, 24LA43 (rentrée 2023-2024) et 25RT45 (rentrée 2024-2025)", () => {
    expect(formaterMatricule(prefixeMatricule(rentree2023, { codeMatricule: "LC" }), 5)).toBe("24LC05");
    expect(formaterMatricule(prefixeMatricule(rentree2023, { codeMatricule: "LA" }), 43)).toBe("24LA43");
    expect(formaterMatricule(prefixeMatricule(rentree2024, { codeMatricule: "RT" }), 45)).toBe("25RT45");
  });

  it("administration publique (LAP), carte 24AP35", () => {
    expect(formaterMatricule(prefixeMatricule(rentree2023, { codeMatricule: "AP" }), 35)).toBe("24AP35");
  });

  it("au-delà de 99, le numéro s'allonge sans boucler", () => {
    expect(formaterMatricule("24LC", 100)).toBe("24LC100");
  });
});

describe("lireMatricule", () => {
  it.each([
    ["24LC05", "24LC05"],
    ["24 lc 05", "24LC05"],
    ["24-LA-43", "24LA43"],
    ["25RT45", "25RT45"],
    ["27LC120", "27LC120"],
  ])("« %s » → %s", (brut, attendu) => {
    expect(lireMatricule(brut)).toBe(attendu);
  });

  it.each(["CIRAS-2026-0002", "24LC5", "2LC05", "24L05", "24LCX05"])("refuse « %s »", (brut) => {
    expect(lireMatricule(brut)).toBeNull();
  });
});

describe("lireMatricule - format des listes 2026-2027 (LIC-INFO1A-AP-01-26)", () => {
  // Relevés sur les listes affichées par la Scolarité (LIC 1 INFO A/B/C, LIC 2 INFO A/B, LIC 1/2/3 AP).
  it.each([
    ["LIC-INFO1A-AP-01-26", "LIC-INFO1A-AP-01-26"],
    ["LIC-INFO2B-AP-01-27", "LIC-INFO2B-AP-01-27"],
    ["LIC-TA3-AP-47-26", "LIC-TA3-AP-47-26"],
    ["LIC-TA1-AN-15-26", "LIC-TA1-AN-15-26"],
    ["LIC-INFO1A-EL-85-27", "LIC-INFO1A-EL-85-27"],
    // Défauts de saisie ou d'impression tolérés : minuscules, espaces au lieu de tirets, tirets typographiques.
    ["LIC-INFO1A-AP 01-26", "LIC-INFO1A-AP-01-26"],
    ["lic info1c ag 15 26", "LIC-INFO1C-AG-15-26"],
    ["  LIC–TA2–AL–54–26 ", "LIC-TA2-AL-54-26"],
    ["LIC--INFO1B--AF--01--26", "LIC-INFO1B-AF-01-26"],
    // Numéro tapé sans zéro : ramené à deux chiffres, comme sur la liste.
    ["LIC-INFO1A-AP-1-26", "LIC-INFO1A-AP-01-26"],
    ["LIC-TA3-AP-147-26", "LIC-TA3-AP-147-26"],
  ])("« %s » → %s", (brut, attendu) => {
    expect(lireMatricule(brut)).toBe(attendu);
  });

  it.each([
    "LIC-INFO1A-AP-01", // année manquante
    "LIC-INFO1A-A-01-26", // une seule initiale
    "LIC-INFO1A-APX-01-26", // trois initiales
    "LIC-INFO1A-AP-01-2026", // année sur quatre chiffres
    "LIC-1A-AP-01-26", // code de classe sans lettre initiale
    "INFO1A-AP-01-26", // cycle manquant
    "ENS-0001",
    "DIRECTION",
  ])("refuse « %s »", (brut) => {
    expect(lireMatricule(brut)).toBeNull();
  });
});

describe("normaliserIdentifiant (connexion)", () => {
  it("ramène un matricule tapé librement à sa forme enregistrée", () => {
    expect(normaliserIdentifiant("lic info1a ap 01 26")).toBe("LIC-INFO1A-AP-01-26");
    expect(normaliserIdentifiant(" 24lc05 ")).toBe("24LC05");
    expect(normaliserIdentifiant("24–LC–05")).toBe("24LC05"); // tirets typographiques copiés d'un traitement de texte
  });

  it("laisse les autres identifiants tels quels (hors espaces de bord)", () => {
    expect(normaliserIdentifiant(" ENS-0001 ")).toBe("ENS-0001");
    expect(normaliserIdentifiant("DIRECTION")).toBe("DIRECTION");
    expect(normaliserIdentifiant("CIRAS-0001")).toBe("CIRAS-0001");
  });
});

describe("matricule du personnel", () => {
  it("division, initiales, numéro et année", () => {
    expect(formaterMatriculePersonnel("DAP", "Mbemba", "Bruno", 1, 2026)).toBe("DAP-MB-01-26");
    expect(formaterMatriculePersonnel("DSE", "Évouna", "Ève", 12, 2027)).toBe("DSE-EE-12-27");
    expect(FORMAT_MATRICULE_PERSONNEL.test("DAP-MB-01-26")).toBe(true);
  });

  it("se tape librement à la connexion", () => {
    expect(normaliserIdentifiant(" dap mb 1 26 ")).toBe("DAP-MB-01-26");
    expect(normaliserIdentifiant("dse–ee–12–27")).toBe("DSE-EE-12-27");
    expect(lireMatricule("DAP-MB-01-26")).toBeNull();
  });
});
