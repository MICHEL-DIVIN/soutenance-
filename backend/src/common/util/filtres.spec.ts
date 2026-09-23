import { describe, expect, it } from "vitest";
import { filtresDefinis } from "./filtres.js";

describe("filtresDefinis", () => {
  it("retire les clés à undefined", () => {
    expect(filtresDefinis({ a: "x", b: undefined, c: 1 })).toEqual({ a: "x", c: 1 });
  });

  it("garde null et les chaînes vides (seul undefined est retiré)", () => {
    expect(filtresDefinis({ a: null, b: "" })).toEqual({ a: null, b: "" });
  });

  it("renvoie un objet vide si tout est undefined", () => {
    expect(filtresDefinis({ a: undefined, b: undefined })).toEqual({});
  });

  it("ne modifie rien si aucune clé n'est undefined", () => {
    expect(filtresDefinis({ a: 1, b: 2 })).toEqual({ a: 1, b: 2 });
  });
});
