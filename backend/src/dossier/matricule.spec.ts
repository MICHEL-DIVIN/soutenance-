import { describe, expect, it } from "vitest";
import { erreurPrefixeMatricule, formaterMatricule, lireMatricule, prefixeMatricule } from "./matricule.js";

const rentree2023 = { dateFin: "2024-07-31" };
const rentree2024 = { dateFin: "2025-07-31" };

describe("matricule CFI-CIRAS", () => {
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

  it("refuse une classe sans code de matricule ou avec un code mal formé", () => {
    expect(erreurPrefixeMatricule({ nom: "L1 Informatique C", codeMatricule: null })).toContain("L1 Informatique C");
    expect(erreurPrefixeMatricule({ nom: "X", codeMatricule: "C" })).not.toBeNull();
    expect(erreurPrefixeMatricule({ nom: "X", codeMatricule: "RT" })).toBeNull();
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
