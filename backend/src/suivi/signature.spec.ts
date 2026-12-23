import { describe, expect, it } from "vitest";
import { empreinteSignature, erreurSignature, referenceSignature, signatureNettoyee, type SignatureManuscrite } from "./signature.js";

function traitDroit(x1: number, y1: number, x2: number, y2: number, pas = 20): SignatureManuscrite {
  const points: number[] = [];
  for (let i = 0; i <= pas; i++) points.push(x1 + ((x2 - x1) * i) / pas, y1 + ((y2 - y1) * i) / pas);
  return { traits: [points] };
}

describe("erreurSignature", () => {
  it("accepte un tracé suffisamment long et étendu", () => {
    expect(erreurSignature(traitDroit(50, 50, 350, 50))).toBeNull();
  });

  it("refuse une signature vide", () => {
    expect(erreurSignature({ traits: [] })).toMatch(/vide/);
  });

  it("refuse un simple point (tapotement)", () => {
    expect(erreurSignature({ traits: [[100, 100]] })).toMatch(/court|petit/);
  });

  it("refuse un tracé trop court", () => {
    expect(erreurSignature(traitDroit(100, 100, 110, 100))).toMatch(/court/);
  });

  it("refuse un tracé assez long mais confiné (boîte englobante trop petite)", () => {
    // Un aller-retour sur 10 unités : longueur cumulée > 200, mais l'étendue reste minuscule.
    const points: number[] = [];
    for (let i = 0; i < 30; i++) points.push(100 + (i % 2) * 10, 100);
    expect(erreurSignature({ traits: [points] })).toMatch(/petit/);
  });

  it("refuse un point hors du cadre 1000×400", () => {
    expect(erreurSignature(traitDroit(50, 50, 1200, 50))).toMatch(/cadre/);
  });

  it("refuse un trait de longueur impaire (coordonnée x sans y)", () => {
    expect(erreurSignature({ traits: [[50, 50, 100]] })).toMatch(/mal formée/);
  });

  it("refuse plus de 40 traits", () => {
    const traits = Array.from({ length: 41 }, () => traitDroit(50, 50, 350, 50).traits[0]);
    expect(erreurSignature({ traits })).toMatch(/40 traits/);
  });

  it("refuse plus de 4000 points", () => {
    expect(erreurSignature(traitDroit(50, 50, 350, 50, 4001))).toMatch(/4000 points/);
  });
});

describe("signatureNettoyee", () => {
  it("arrondit toutes les coordonnées", () => {
    const nettoyee = signatureNettoyee({ traits: [[1.4, 2.6]] });
    expect(nettoyee.traits[0]).toEqual([1, 3]);
  });
});

describe("empreinteSignature / referenceSignature", () => {
  const fiche = { id: "fic_1", seanceId: "sea_1", redacteurId: "bur_1", signataireId: "usr_1", contenuTraite: "• Modèle OSI\nCours sur X", remarques: "" };
  const signature: SignatureManuscrite = { traits: [[0, 0, 10, 10]] };

  it("produit une empreinte déterministe", () => {
    const a = empreinteSignature(fiche, signature, "2026-09-22");
    const b = empreinteSignature(fiche, signature, "2026-09-22");
    expect(a).toBe(b);
  });

  it("un autre signataire ou un autre rédacteur change l'empreinte", () => {
    const a = empreinteSignature(fiche, signature, "2026-09-22");
    expect(empreinteSignature({ ...fiche, signataireId: "usr_2" }, signature, "2026-09-22")).not.toBe(a);
    expect(empreinteSignature({ ...fiche, redacteurId: "bur_2" }, signature, "2026-09-22")).not.toBe(a);
  });

  it("cocher un autre contenu notionnel change l'empreinte", () => {
    const a = empreinteSignature(fiche, signature, "2026-09-22");
    const b = empreinteSignature({ ...fiche, contenuTraite: "• Modèle TCP/IP\nCours sur X" }, signature, "2026-09-22");
    expect(a).not.toBe(b);
  });

  it("toute modification du contenu change l'empreinte", () => {
    const a = empreinteSignature(fiche, signature, "2026-09-22");
    const b = empreinteSignature({ ...fiche, contenuTraite: "Cours sur Y" }, signature, "2026-09-22");
    expect(a).not.toBe(b);
  });

  it("formate la référence en trois groupes de 4", () => {
    const empreinte = empreinteSignature(fiche, signature, "2026-09-22");
    expect(referenceSignature(empreinte)).toMatch(/^[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{4}$/);
  });
});
