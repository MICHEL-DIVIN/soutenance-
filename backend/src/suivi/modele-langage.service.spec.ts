import { afterEach, describe, expect, it, vi } from "vitest";
import type { ConfigService } from "@nestjs/config";
import { ModeleLangageService } from "./modele-langage.service.js";
import type { EnvVariables } from "../config/env.validation.js";

const service = (cle?: string) =>
  new ModeleLangageService({ get: (nom: string) => (nom === "GEMINI_API_KEY" ? cle : "modele-test") } as unknown as ConfigService<EnvVariables, true>);

const reponseModele = (texte: string, status = 200) =>
  ({ ok: status === 200, status, json: async () => ({ candidates: [{ content: { parts: [{ text: texte }] } }] }) }) as Response;

describe("ModeleLangageService", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("sans clé, n'appelle rien et renvoie null", async () => {
    const appel = vi.fn();
    vi.stubGlobal("fetch", appel);
    expect(service().disponible).toBe(false);
    expect(await service().generer("consigne", "données")).toBeNull();
    expect(appel).not.toHaveBeenCalled();
  });

  it("envoie la consigne à part, demande du JSON, et renvoie l'objet produit", async () => {
    const appel = vi.fn().mockResolvedValue(reponseModele('{"paragraphes":["ok"]}'));
    vi.stubGlobal("fetch", appel);
    expect(await service("cle-test").generer("consigne", "données")).toEqual({ paragraphes: ["ok"] });
    const [url, options] = appel.mock.calls[0] as [string, RequestInit];
    expect(url).toContain("/models/modele-test:generateContent");
    expect((options.headers as Record<string, string>)["x-goog-api-key"]).toBe("cle-test");
    const corps = JSON.parse(options.body as string);
    expect(corps.systemInstruction.parts[0].text).toBe("consigne");
    expect(corps.generationConfig.responseMimeType).toBe("application/json");
  });

  it("renvoie null sur une erreur du service, une coupure réseau ou un texte illisible", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(reponseModele("", 429)));
    expect(await service("cle-test").generer("c", "d")).toBeNull();
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("fetch failed")));
    expect(await service("cle-test").generer("c", "d")).toBeNull();
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(reponseModele("pas du json")));
    expect(await service("cle-test").generer("c", "d")).toBeNull();
  });
});
