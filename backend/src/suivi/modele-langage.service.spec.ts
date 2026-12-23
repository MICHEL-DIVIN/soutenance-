import { afterEach, describe, expect, it, vi } from "vitest";
import type { ConfigService } from "@nestjs/config";
import { ModeleLangageService } from "./modele-langage.service.js";
import type { EnvVariables } from "../config/env.validation.js";

const service = (valeurs: Partial<Record<"LLM_URL" | "LLM_CLE", string>> = {}) => {
  const config: Record<string, unknown> = { LLM_MODELE: "qwen-test", LLM_DELAI_MS: 12_000, ...valeurs };
  return new ModeleLangageService({ get: (nom: string) => config[nom] } as unknown as ConfigService<EnvVariables, true>);
};

const reponseModele = (texte: string, status = 200) =>
  ({ ok: status === 200, status, json: async () => ({ choices: [{ message: { role: "assistant", content: texte } }] }) }) as Response;

describe("ModeleLangageService", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("sans adresse du serveur, n'appelle rien et renvoie null", async () => {
    const appel = vi.fn();
    vi.stubGlobal("fetch", appel);
    expect(service().disponible).toBe(false);
    expect(await service().generer("consigne", "données")).toBeNull();
    expect(appel).not.toHaveBeenCalled();
  });

  it("appelle /v1/chat/completions avec la consigne en message système, demande du JSON, et renvoie l'objet produit", async () => {
    const appel = vi.fn().mockResolvedValue(reponseModele('{"paragraphes":["ok"]}'));
    vi.stubGlobal("fetch", appel);
    const s = service({ LLM_URL: "http://qwen.local:8000/v1/" });
    expect(s.disponible).toBe(true);
    expect(await s.generer("consigne", "données")).toEqual({ paragraphes: ["ok"] });
    const [url, options] = appel.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("http://qwen.local:8000/v1/chat/completions");
    expect((options.headers as Record<string, string>).Authorization).toBeUndefined();
    const corps = JSON.parse(options.body as string);
    expect(corps.model).toBe("qwen-test");
    expect(corps.messages).toEqual([
      { role: "system", content: "consigne" },
      { role: "user", content: "données" },
    ]);
    expect(corps.response_format).toEqual({ type: "json_object" });
    expect(options.signal).toBeInstanceOf(AbortSignal);
  });

  it("envoie la clé en Bearer quand elle est fournie et lit un JSON entouré d'un bloc de code", async () => {
    const appel = vi.fn().mockResolvedValue(reponseModele('```json\n{"paragraphes":["ok"]}\n```'));
    vi.stubGlobal("fetch", appel);
    expect(await service({ LLM_URL: "http://qwen.local:8000", LLM_CLE: "cle-test" }).generer("c", "d")).toEqual({ paragraphes: ["ok"] });
    const [url, options] = appel.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("http://qwen.local:8000/v1/chat/completions");
    expect((options.headers as Record<string, string>).Authorization).toBe("Bearer cle-test");
  });

  it("renvoie null sur une erreur du serveur, une coupure réseau, un délai dépassé ou un texte illisible", async () => {
    const s = service({ LLM_URL: "http://qwen.local:8000" });
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(reponseModele("", 503)));
    expect(await s.generer("c", "d")).toBeNull();
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("fetch failed")));
    expect(await s.generer("c", "d")).toBeNull();
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new DOMException("délai", "TimeoutError")));
    expect(await s.generer("c", "d")).toBeNull();
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(reponseModele("pas du json")));
    expect(await s.generer("c", "d")).toBeNull();
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(reponseModele("")));
    expect(await s.generer("c", "d")).toBeNull();
  });
});
