import { beforeAll, describe, expect, it } from "vitest";
import { chiffrer, chiffrerDeterministe, chiffrerOctets, dechiffrer, dechiffrerOctets } from "./chiffrement.js";

beforeAll(() => {
  process.env.CIRAS_CLE_CHIFFREMENT ??= "r0lDxvr-nez6GydVGW9xiqV9PVSPtu7-fcFsbqNQH3I";
});

describe("chiffrer/dechiffrer (non déterministe)", () => {
  it("fait l'aller-retour", () => {
    expect(dechiffrer(chiffrer("Jean Dupont"))).toBe("Jean Dupont");
  });

  it("produit un chiffré différent à chaque appel pour la même valeur (IV aléatoire)", () => {
    expect(chiffrer("Jean Dupont")).not.toBe(chiffrer("Jean Dupont"));
  });

  it("gère les chaînes vides et les caractères non-ASCII", () => {
    expect(dechiffrer(chiffrer(""))).toBe("");
    expect(dechiffrer(chiffrer("Ndjokè Mbéki-Óscar"))).toBe("Ndjokè Mbéki-Óscar");
  });

  it("rejette un chiffré altéré (tag d'authentification invalide)", () => {
    const valide = chiffrer("secret");
    const octets = Buffer.from(valide, "base64url");
    octets[octets.length - 1] ^= 0xff; // corrompt le dernier octet du texte chiffré
    expect(() => dechiffrer(octets.toString("base64url"))).toThrow();
  });
});

describe("chiffrerDeterministe", () => {
  it("produit exactement le même chiffré pour la même valeur (permet une recherche par égalité en base)", () => {
    expect(chiffrerDeterministe("+242060000001")).toBe(chiffrerDeterministe("+242060000001"));
  });

  it("produit un chiffré différent pour des valeurs différentes", () => {
    expect(chiffrerDeterministe("+242060000001")).not.toBe(chiffrerDeterministe("+242060000002"));
  });

  it("reste déchiffrable avec la fonction de déchiffrement générique", () => {
    expect(dechiffrer(chiffrerDeterministe("+242060000001"))).toBe("+242060000001");
  });
});

describe("chiffrerOctets/dechiffrerOctets (fichiers binaires)", () => {
  it("fait l'aller-retour sur un buffer binaire quelconque", () => {
    const original = Buffer.from([0, 1, 2, 255, 254, 128, 10, 13]);
    expect(dechiffrerOctets(chiffrerOctets(original))).toEqual(original);
  });
});
