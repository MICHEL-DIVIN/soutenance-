import { afterEach, describe, expect, it, vi } from "vitest";
import type { ConfigService } from "@nestjs/config";
import { GesflowProvider } from "./gesflow.provider.js";
import type { EnvVariables } from "../../../config/env.validation.js";
import type { ParametresService } from "../../../systeme/parametres.service.js";

/** Fournisseur avec une configuration fixe : clé de test, URL par défaut, expéditeur facultatif. */
const fournisseur = (cle: string | undefined = "12|cle-test", expediteur?: string) =>
  new GesflowProvider(
    { get: (nom: string) => (nom === "CIRAS_SMS_SECRET" ? cle : undefined) } as unknown as ConfigService<EnvVariables, true>,
    { expediteurSms: async () => expediteur } as unknown as ParametresService,
  );

const reponse = (status: number, corps: unknown) => ({ ok: status >= 200 && status < 300, status, json: async () => corps }) as Response;

describe("GesflowProvider (GESFLOW SENDER)", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("envoie le SMS à /api/v1/messages avec la clé, la clé d'idempotence et le numéro sans « + »", async () => {
    const appel = vi.fn().mockResolvedValue(reponse(201, { data: { id: 42, status: "processing" } }));
    vi.stubGlobal("fetch", appel);
    expect(await fournisseur().envoyer("+242066000000", "Votre code : 123456", "sms_abc")).toEqual({ ok: true, idExterne: "42" });
    const [url, options] = appel.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("https://sender.gesflow.biz/api/v1/messages");
    const entetes = options.headers as Record<string, string>;
    expect(entetes.Authorization).toBe("Bearer 12|cle-test");
    expect(entetes["Idempotency-Key"]).toBe("sms_abc");
    expect(entetes["User-Agent"]).toBe("eduKa/1.0");
    const corps = JSON.parse(options.body as string);
    expect(corps).toEqual({ channel: "sms", phone: "242066000000", text: "Votre code : 123456" });
  });

  it("transmet le Sender ID réglé par l'administrateur", async () => {
    const appel = vi.fn().mockResolvedValue(reponse(201, { data: { id: 7, status: "processing" } }));
    vi.stubGlobal("fetch", appel);
    await fournisseur("12|cle-test", "CFI-CIRAS").envoyer("+242055000000", "Bonjour");
    const corps = JSON.parse((appel.mock.calls[0] as [string, RequestInit])[1].body as string);
    expect(corps.sender_id).toBe("CFI-CIRAS");
  });

  it("422 (validation ou solde insuffisant) = échec définitif, avec le message de Gesflow", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(reponse(422, { message: "Solde de crédits insuffisant pour envoyer ce message." })));
    expect(await fournisseur().envoyer("+242066000000", "x")).toEqual({
      ok: false,
      erreur: "Gesflow : Solde de crédits insuffisant pour envoyer ce message.",
      definitif: true,
    });
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(reponse(422, { message: "Le numéro est invalide.", errors: { phone: ["Numéro congolais attendu."] } })));
    expect(await fournisseur().envoyer("+33612345678", "x")).toMatchObject({ erreur: "Gesflow : Numéro congolais attendu.", definitif: true });
  });

  it("409, 429, 5xx et coupure réseau = à réessayer", async () => {
    for (const status of [409, 429, 500]) {
      vi.stubGlobal("fetch", vi.fn().mockResolvedValue(reponse(status, { message: "Plus tard." })));
      expect(await fournisseur().envoyer("+242066000000", "x")).toMatchObject({ ok: false, definitif: false });
    }
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("fetch failed")));
    expect(await fournisseur().envoyer("+242066000000", "x")).toEqual({ ok: false, erreur: "fetch failed", definitif: false });
  });

  it("un statut « failed » dès la réponse (sandbox) est un échec définitif ; sans clé, rien n'est appelé", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(reponse(201, { data: { id: 9, status: "failed", failure_reason: "Échec simulé" } })));
    expect(await fournisseur().envoyer("+242000000000", "x")).toEqual({ ok: false, erreur: "Échec simulé", definitif: true });
    const appel = vi.fn();
    vi.stubGlobal("fetch", appel);
    expect(await fournisseur("").envoyer("+242066000000", "x")).toMatchObject({ ok: false, definitif: true });
    expect(appel).not.toHaveBeenCalled();
  });
});
