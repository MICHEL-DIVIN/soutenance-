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
