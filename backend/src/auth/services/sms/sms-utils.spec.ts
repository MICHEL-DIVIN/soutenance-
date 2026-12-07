import { describe, expect, it } from "vitest";
import { numeroAutorise, versE164 } from "./sms-utils.js";

describe("versE164", () => {
  it("normalise un numéro déjà au format +XXX", () => {
    expect(versE164("+242 06 123 45 67")).toBe("+242061234567");
  });

  it("ajoute le + manquant", () => {
    expect(versE164("242061234567")).toBe("+242061234567");
  });

  it("refuse un numéro trop court", () => {
    expect(versE164("+123")).toBeNull();
  });

  it("refuse un numéro sans aucun chiffre", () => {
    expect(versE164("abc")).toBeNull();
  });
});

describe("numeroAutorise", () => {
  it("autorise tout numéro quand la liste n'est pas définie", () => {
    expect(numeroAutorise("+242061234567", undefined)).toBe(true);
  });

  it("autorise tout numéro quand la liste est vide", () => {
    expect(numeroAutorise("+242061234567", "")).toBe(true);
  });

  it("autorise un numéro exact dans la liste", () => {
    expect(numeroAutorise("+242061234567", "+242061234567,+242069999999")).toBe(true);
  });

  it("autorise un numéro par préfixe", () => {
    expect(numeroAutorise("+242061234567", "+24206")).toBe(true);
  });

  it("refuse un numéro hors liste", () => {
    expect(numeroAutorise("+33612345678", "+242061234567")).toBe(false);
  });
});

describe("versE164 et numéros nationaux", () => {
  it("donne l'indicatif +242 à un numéro national au lieu d'un « + » nu", () => {
    expect(versE164("06 123 45 67")).toBe("+242061234567");
  });
});
