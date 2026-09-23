import { describe, expect, it } from "vitest";
import { versCsv } from "./csv.js";

describe("versCsv", () => {
  it("retourne une chaîne vide pour un tableau vide", () => {
    expect(versCsv([])).toBe("");
  });

  it("produit l'entête depuis les clés du premier enregistrement", () => {
    expect(versCsv([{ a: 1, b: "x" }])).toBe("a,b\n1,x");
  });

  it("échappe les valeurs contenant une virgule, un guillemet ou un retour à la ligne", () => {
    expect(versCsv([{ nom: "Doe, Jean" }])).toBe('nom\n"Doe, Jean"');
    expect(versCsv([{ nom: 'Le "Test"' }])).toBe('nom\n"Le ""Test"""');
    expect(versCsv([{ nom: "Ligne1\nLigne2" }])).toBe('nom\n"Ligne1\nLigne2"');
  });

  it("représente null/undefined par une cellule vide", () => {
    expect(versCsv([{ a: null, b: undefined }])).toBe("a,b\n,");
  });
});
