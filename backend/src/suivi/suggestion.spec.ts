import { describe, expect, it } from "vitest";
import { motsCles, suggererParMotsCles, validerSuggestionModele } from "./suggestion.js";

const CONTENUS = [
  { id: "c1", titre: "Variables et types", objectifPedagogique: "Déclarer et utiliser des variables" },
  { id: "c2", titre: "Structures de contrôle", objectifPedagogique: "Écrire des conditions et des boucles" },
  { id: "c3", titre: "Fonctions", objectifPedagogique: "Découper un programme en fonctions réutilisables" },
];

describe("motsCles", () => {
  it("retire accents, casse, mots courts et mots vides, et ramène le pluriel simple", () => {
    expect([...motsCles("Les Contrôles et la séance")]).toEqual(["controle"]);
  });
});

describe("suggererParMotsCles", () => {
  it("propose le contenu dont un mot du titre figure dans le texte", () => {
    expect(suggererParMotsCles("Nous avons vu les variables puis les fonctions.", CONTENUS)).toEqual(["c1", "c3"]);
  });
  it("s'appuie aussi sur l'objectif pédagogique (deux mots en commun)", () => {
    expect(suggererParMotsCles("Exercices sur les conditions et les boucles", CONTENUS)).toEqual(["c2"]);
  });
  it("ne propose rien pour un texte sans rapport ou vide", () => {
    expect(suggererParMotsCles("Vidéoprojecteur en panne", CONTENUS)).toEqual([]);
    expect(suggererParMotsCles("", CONTENUS)).toEqual([]);
  });
});

describe("validerSuggestionModele", () => {
  it("garde les seuls identifiants connus, sans doublon, dans l'ordre du programme", () => {
    expect(validerSuggestionModele({ contenuIds: ["c3", "inconnu", "c1", "c3"] }, CONTENUS)).toEqual(["c1", "c3"]);
  });
  it("accepte une liste vide", () => {
    expect(validerSuggestionModele({ contenuIds: [] }, CONTENUS)).toEqual([]);
  });
  it("renvoie null pour une réponse illisible", () => {
    expect(validerSuggestionModele(null, CONTENUS)).toBeNull();
    expect(validerSuggestionModele({ ids: ["c1"] }, CONTENUS)).toBeNull();
    expect(validerSuggestionModele("c1", CONTENUS)).toBeNull();
  });
});
