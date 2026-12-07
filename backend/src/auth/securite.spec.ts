import { beforeAll, describe, expect, it } from "vitest";
import {
  codeUsageUnique,
  erreurFormatTelephone,
  erreurRobustesse,
  hacherCode,
  hacherJeton,
  hacherMotDePasse,
  normaliserTelephone,
  nouveauJeton,
  verifierMotDePasse,
} from "./securite.js";

beforeAll(() => {
  process.env.CIRAS_CLE_CHIFFREMENT ??= "r0lDxvr-nez6GydVGW9xiqV9PVSPtu7-fcFsbqNQH3I";
});

describe("mot de passe (argon2id)", () => {
  it("hache puis vérifie correctement un mot de passe valide", async () => {
    const hachage = await hacherMotDePasse("Azerty12");
    expect(hachage).not.toBe("Azerty12");
    await expect(verifierMotDePasse("Azerty12", hachage)).resolves.toBe(true);
  });

  it("refuse un mauvais mot de passe", async () => {
    const hachage = await hacherMotDePasse("Azerty12");
    await expect(verifierMotDePasse("MauvaisMdp1", hachage)).resolves.toBe(false);
  });

  it("refuse un hachage corrompu sans lever d'exception", async () => {
    await expect(verifierMotDePasse("Azerty12", "pas-un-hachage-argon2")).resolves.toBe(false);
  });
});

describe("erreurRobustesse", () => {
  it("accepte un mot de passe conforme", () => {
    expect(erreurRobustesse("Azerty12")).toBeNull();
  });

  it("refuse un mot de passe trop court", () => {
    expect(erreurRobustesse("Az1")).toMatch(/8 caractères/);
  });

  it("refuse un mot de passe sans lettre", () => {
    expect(erreurRobustesse("12345678")).toMatch(/lettre/);
  });

  it("refuse un mot de passe sans chiffre", () => {
    expect(erreurRobustesse("abcdefgh")).toMatch(/chiffre/);
  });
});

describe("jeton de session", () => {
  it("génère des jetons uniques et les hache de façon déterministe", () => {
    const a = nouveauJeton();
    const b = nouveauJeton();
    expect(a).not.toBe(b);
    expect(hacherJeton(a)).toBe(hacherJeton(a));
    expect(hacherJeton(a)).not.toBe(hacherJeton(b));
  });
});

describe("code de vérification", () => {
  it("génère un code à 6 chiffres", () => {
    expect(codeUsageUnique()).toMatch(/^\d{6}$/);
  });

  it("hache un code de façon déterministe", () => {
    expect(hacherCode("123456")).toBe(hacherCode("123456"));
    expect(hacherCode("123456")).not.toBe(hacherCode("654321"));
  });
});

describe("téléphone", () => {
  it("normalise en gardant seulement chiffres et +", () => {
    expect(normaliserTelephone("+242 06 123 45 67")).toBe("+242061234567");
  });

  it("accepte un numéro au format valide", () => {
    expect(erreurFormatTelephone("+242061234567")).toBeNull();
  });

  it("refuse un numéro trop court", () => {
    expect(erreurFormatTelephone("+2420")).not.toBeNull();
  });
});

describe("téléphone congolais (+242, 9 chiffres)", () => {
  it.each(["06 123 45 67", "061234567", "+242 06 123 45 67", "00242 06 123 45 67", "242061234567"])("ramène « %s » à la forme +242061234567", (saisie) => {
    expect(normaliserTelephone(saisie)).toBe("+242061234567");
    expect(erreurFormatTelephone(saisie)).toBeNull();
  });

  it.each(["04 123 45 67", "05 123 45 67", "06 123 45 67"])("accepte les préfixes congolais : %s", (saisie) => {
    expect(erreurFormatTelephone(saisie)).toBeNull();
  });

  it.each([
    ["8 chiffres", "06123456"],
    ["10 chiffres", "0612345678"],
    ["préfixe inconnu", "071234567"],
    ["préfixe 01", "012345678"],
    ["préfixe 02", "021234567"],
    ["fixe en 22", "222123456"],
    ["9 chiffres sans 0", "612345678"],
    ["+242 avec 8 chiffres", "+24206123456"],
    ["indicatif étranger", "+33612345678"],
    ["chiffres au hasard", "123456789012"],
  ])("refuse un numéro mal formé (%s)", (_cas, saisie) => {
    expect(erreurFormatTelephone(saisie)).toMatch(/congolais/);
  });
});
