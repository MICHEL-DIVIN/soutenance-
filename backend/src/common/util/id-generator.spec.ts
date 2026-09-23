import { describe, expect, it } from "vitest";
import { genererId } from "./id-generator.js";

describe("genererId", () => {
  it("produit un identifiant préfixé au format prefixe_hex12", () => {
    expect(genererId("usr")).toMatch(/^usr_[0-9a-f]{12}$/);
  });

  it("ne répète jamais deux identifiants sur un grand échantillon", () => {
    const ids = new Set(Array.from({ length: 5000 }, () => genererId("usr")));
    expect(ids.size).toBe(5000);
  });
});
