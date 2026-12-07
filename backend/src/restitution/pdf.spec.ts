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

describe("versPdf - mise en page", () => {
  const presences = Array.from({ length: 30 }, (_, i) => ({
    Date: i < 15 ? "2026-10-18" : "2026-10-20",
    Horaire: "15:43-17:43",
    UE: "Algorithmique avancée",
    Classe: "L3 Génie Logiciel",
    Enseignant: "Enseignant Nzila",
    Matricule: `24LC${String(i + 1).padStart(2, "0")}`,
    Nom: `Nom très long numéro ${i}`,
    Prénom: "Exaucée",
    Statut: i % 4 === 0 ? "Absent" : "Présent",
    Pointage: "Saisie de l'enseignant, sans téléphone",
    Justificatif: "",
  }));

  it("regroupe par séance, colore les statuts et reste un PDF valide", async () => {
    const buffer = await versPdf("Présences en détail", presences, {
      regrouperPar: ["Date", "Horaire", "UE", "Classe", "Enseignant"],
      resumeGroupe: (l) => `${l.length} étudiants`,
      couleurs: { Statut: { Absent: "#c83f20" } },
    });
    expect(buffer.subarray(0, 5).toString("ascii")).toBe("%PDF-");
  });

  it("passe en paysage quand le tableau a beaucoup de colonnes", async () => {
    const buffer = await versPdf("Large", presences.slice(0, 3));
    // A4 paysage : MediaBox 841.89 x 595.28
    expect(buffer.toString("latin1")).toMatch(/MediaBox \[0 0 841\.89 595\.28\]/);
  });
});
