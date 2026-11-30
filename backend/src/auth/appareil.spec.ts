import { describe, expect, it } from "vitest";
import { appareilDeConnexion, decrireNavigateur } from "./appareil.js";

const CHROME_WINDOWS = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
const EDGE_WINDOWS = `${CHROME_WINDOWS} Edg/131.0.0.0`;
const SAFARI_IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1";

describe("decrireNavigateur", () => {
  it("reconnaît le navigateur et le système, sans la version", () => {
    expect(decrireNavigateur(CHROME_WINDOWS)).toBe("Chrome sur Windows");
    expect(decrireNavigateur(EDGE_WINDOWS)).toBe("Edge sur Windows");
    expect(decrireNavigateur(SAFARI_IPHONE)).toBe("Safari sur iPhone ou iPad");
  });

  it("reste lisible pour un en-tête absent ou inconnu", () => {
    expect(decrireNavigateur(undefined)).toBe("Appareil inconnu");
    expect(decrireNavigateur("okhttp/4.12.0")).toBe("Appareil inconnu");
  });
});

describe("appareilDeConnexion", () => {
  it("une mise à jour du navigateur ne change pas l'empreinte", () => {
    const avant = appareilDeConnexion({ userAgent: CHROME_WINDOWS });
    const apres = appareilDeConnexion({ userAgent: CHROME_WINDOWS.replace("131.0.0.0", "132.0.0.0") });
    expect(apres.empreinte).toBe(avant.empreinte);
  });

  it("l'identifiant d'installation de l'application prime sur le navigateur", () => {
    const a = appareilDeConnexion({ identifiantAppareil: "app-1", appareilDecrit: "Samsung SM-A155F · Android 14", userAgent: "okhttp/4.12.0" });
    const b = appareilDeConnexion({ identifiantAppareil: "app-2", appareilDecrit: "Samsung SM-A155F · Android 14", userAgent: "okhttp/4.12.0" });
    expect(a.description).toBe("Samsung SM-A155F · Android 14");
    expect(a.empreinte).not.toBe(b.empreinte);
    expect(a.empreinte).not.toContain("app-1"); // jamais l'identifiant brut
  });
});
