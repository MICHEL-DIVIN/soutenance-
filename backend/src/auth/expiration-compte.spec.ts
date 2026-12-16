import { describe, expect, it } from "vitest";
import { estExpire } from "./expiration-compte.js";

describe("RG-COMPTE-EXP - expiration annuelle du compte étudiant", () => {
  it("un compte encore inscrit pour une année non terminée reste ouvert", () => {
    expect(estExpire(1, 1)).toBe(false);
  });

  it("un compte dont toutes les inscriptions sont terminées (ou abandonnées) expire", () => {
    expect(estExpire(3, 0)).toBe(true);
  });

  it("la réinscription pour la nouvelle année rouvre le compte", () => {
    expect(estExpire(2, 1)).toBe(false);
  });

  it("un compte sans aucune inscription n'expire pas (pas d'année de rattachement)", () => {
    expect(estExpire(0, 0)).toBe(false);
  });
});
