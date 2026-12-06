import { describe, expect, it } from "vitest";
import { calculerHmacQR, genererSecretSeance, hmacValide } from "./qr-code.js";

describe("genererSecretSeance", () => {
  it("génère un secret non vide, différent à chaque appel", () => {
    const a = genererSecretSeance();
    const b = genererSecretSeance();
    expect(a.length).toBeGreaterThan(20);
    expect(a).not.toBe(b);
  });
});

describe("calculerHmacQR", () => {
  it("est déterministe : mêmes entrées, même sortie", () => {
    expect(calculerHmacQR("secret-de-test", "sea_123", 12345)).toBe(calculerHmacQR("secret-de-test", "sea_123", 12345));
  });

  it("change si le secret change", () => {
    expect(calculerHmacQR("secret-a", "sea_123", 12345)).not.toBe(calculerHmacQR("secret-b", "sea_123", 12345));
  });

  it("change si l'identifiant de séance change", () => {
    expect(calculerHmacQR("secret-de-test", "sea_123", 12345)).not.toBe(calculerHmacQR("secret-de-test", "sea_999", 12345));
  });

  it("change si la tranche change", () => {
    expect(calculerHmacQR("secret-de-test", "sea_123", 12345)).not.toBe(calculerHmacQR("secret-de-test", "sea_123", 12346));
  });

  it("produit toujours une sortie de longueur stable (10 octets en base64url)", () => {
    const hmac = calculerHmacQR("secret-de-test", "sea_123", 12345);
    expect(Buffer.from(hmac, "base64url").length).toBe(10);
  });

  // Vecteur figé (secret="secret-vecteur-fixe", seanceId="sea_ref", tranche=1000000) : l'implémentation
  // mobile (@noble/hashes, voir mobile/lib/qrHorsLigne.ts) doit produire EXACTEMENT la même sortie sur ce même
  // vecteur - c'est le test de compatibilité croisée backend/mobile, à rejouer côté mobile.
  it("vecteur de référence fixe (pour compatibilité croisée avec l'implémentation mobile)", () => {
    expect(calculerHmacQR("secret-vecteur-fixe", "sea_ref", 1_000_000)).toBe("ttaRPYB5XiKBLA");
  });
});

describe("hmacValide", () => {
  it("accepte deux valeurs identiques", () => {
    const hmac = calculerHmacQR("secret-de-test", "sea_123", 12345);
    expect(hmacValide(hmac, hmac)).toBe(true);
  });

  it("refuse deux valeurs différentes", () => {
    const a = calculerHmacQR("secret-de-test", "sea_123", 12345);
    const b = calculerHmacQR("secret-de-test", "sea_123", 12346);
    expect(hmacValide(a, b)).toBe(false);
  });

  it("refuse des longueurs différentes sans lever d'exception", () => {
    expect(hmacValide("abc", "abcdef")).toBe(false);
  });
});
