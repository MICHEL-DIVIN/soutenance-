import { describe, expect, it } from "vitest";
import { contenusDecoupes, contenusTraites, feuilles, ordonnerEnArbre } from "./contenus.js";

// Chapitre 1 découpé en deux sections, chapitre 2 sans sous-contenus.
const PROGRAMME = [
  { id: "ch2", contenuParentId: null, ordre: 2, titre: "Routage" },
  { id: "s12", contenuParentId: "ch1", ordre: 2, titre: "Adressage IPv6" },
  { id: "ch1", contenuParentId: null, ordre: 1, titre: "Adressage" },
  { id: "s11", contenuParentId: "ch1", ordre: 1, titre: "Adressage IPv4" },
];

describe("sous-contenus notionnels", () => {
  it("range chaque contenu avant ses sous-contenus, avec sa profondeur", () => {
    expect(ordonnerEnArbre(PROGRAMME).map((c) => [c.id, c.niveau])).toEqual([
      ["ch1", 0],
      ["s11", 1],
      ["s12", 1],
      ["ch2", 0],
    ]);
  });

  it("gère plusieurs niveaux et remet au premier niveau un contenu au parent absent", () => {
    const liste = [
      { id: "a", contenuParentId: null, ordre: 1, titre: "A" },
      { id: "b", contenuParentId: "a", ordre: 1, titre: "B" },
      { id: "c", contenuParentId: "b", ordre: 1, titre: "C" },
      { id: "d", contenuParentId: "inconnu", ordre: 2, titre: "D" },
    ];
    expect(ordonnerEnArbre(liste).map((c) => `${c.id}${c.niveau}`)).toEqual(["a0", "b1", "c2", "d0"]);
  });

  it("ne perd aucun contenu pris dans une boucle", () => {
    const boucle = [
      { id: "x", contenuParentId: "y", ordre: 1, titre: "X" },
      { id: "y", contenuParentId: "x", ordre: 2, titre: "Y" },
    ];
    expect(ordonnerEnArbre(boucle).map((c) => c.id).sort()).toEqual(["x", "y"]);
  });

  it("distingue les contenus découpés des contenus à cocher", () => {
    expect([...contenusDecoupes(PROGRAMME)]).toEqual(["ch1"]);
    expect(feuilles(PROGRAMME).map((c) => c.id).sort()).toEqual(["ch2", "s11", "s12"]);
  });

  it("ne tient un contenu découpé pour traité que lorsque tous ses sous-contenus le sont", () => {
    expect([...contenusTraites(PROGRAMME, new Set(["s11"]))].sort()).toEqual(["s11"]);
    expect([...contenusTraites(PROGRAMME, new Set(["s11", "s12"]))].sort()).toEqual(["ch1", "s11", "s12"]);
  });

  it("ignore la citation directe d'un contenu découpé", () => {
    expect([...contenusTraites(PROGRAMME, new Set(["ch1"]))]).toEqual([]);
  });

  it("garde la règle d'avant pour un programme sans sous-contenus", () => {
    const plat = [
      { id: "a", ordre: 1, titre: "A" },
      { id: "b", ordre: 2, titre: "B" },
    ];
    expect([...contenusTraites(plat, new Set(["b"]))]).toEqual(["b"]);
    expect(feuilles(plat)).toHaveLength(2);
  });
});
