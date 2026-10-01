import { describe, expect, it } from "vitest";
import { versPdf } from "./pdf.js";

describe("versPdf", () => {
  it("produit un PDF valide (signature %PDF) même sans lignes", async () => {
    const buffer = await versPdf("Titre vide", []);
    expect(buffer.subarray(0, 5).toString("ascii")).toBe("%PDF-");
  });

  it("produit un PDF valide avec des lignes tabulaires", async () => {
    const buffer = await versPdf("Tableau de bord", [
      { Classe: "L3 GL", "Taux (%)": 92 },
      { Classe: "M1 GL", "Taux (%)": 88 },
    ]);
    expect(buffer.subarray(0, 5).toString("ascii")).toBe("%PDF-");
    expect(buffer.length).toBeGreaterThan(500);
  });

  it("pagine sur un grand nombre de lignes sans lever d'erreur", async () => {
    const lignes = Array.from({ length: 200 }, (_, i) => ({ Étudiant: `Étudiant ${i}`, Statut: i % 2 === 0 ? "Présent" : "Absent" }));
    const buffer = await versPdf("Longue liste", lignes);
    expect(buffer.subarray(0, 5).toString("ascii")).toBe("%PDF-");
  });
});
