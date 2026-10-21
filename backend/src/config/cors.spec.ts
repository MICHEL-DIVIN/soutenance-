import { describe, expect, it } from "vitest";
import { origineCors } from "./cors.js";

describe("origineCors", () => {
  it("renvoie la liste blanche telle quelle, sans espaces ni entrées vides", () => {
    expect(origineCors("https://a.example, https://b.example ,", true)).toEqual(["https://a.example", "https://b.example"]);
  });

  it("désactive CORS en production quand rien n'est renseigné (aucun site tiers autorisé)", () => {
    expect(origineCors(undefined, true)).toBe(false);
    expect(origineCors("", true)).toBe(false);
    expect(origineCors("  ,  ", true)).toBe(false);
  });

  it("accepte toutes les origines hors production quand rien n'est renseigné (développement, tests)", () => {
    expect(origineCors(undefined, false)).toBe(true);
    expect(origineCors("", false)).toBe(true);
  });

  it("une liste renseignée prime, en production comme en développement", () => {
    expect(origineCors("https://a.example", false)).toEqual(["https://a.example"]);
  });
});
