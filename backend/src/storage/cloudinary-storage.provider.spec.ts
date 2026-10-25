import { afterEach, beforeAll, describe, expect, it, vi, type Mock } from "vitest";
import type { ConfigService } from "@nestjs/config";
import type { EnvVariables } from "../config/env.validation.js";
import { CloudinaryStorageProvider, signerCloudinary } from "./cloudinary-storage.provider.js";
import { StockageAvecRepli } from "./stockage-avec-repli.js";
import type { StorageProvider } from "./storage-provider.interface.js";

beforeAll(() => {
  process.env.CIRAS_CLE_CHIFFREMENT ??= "r0lDxvr-nez6GydVGW9xiqV9PVSPtu7-fcFsbqNQH3I";
});
afterEach(() => vi.unstubAllGlobals());

const config = {
  get: (cle: string) => ({ CLOUDINARY_CLOUD_NAME: "demo", CLOUDINARY_API_KEY: "cle-test", CLOUDINARY_API_SECRET: "secret-test" })[cle],
} as unknown as ConfigService<EnvVariables, true>;

describe("signerCloudinary", () => {
  it("reproduit l'exemple de la documentation officielle de Cloudinary", () => {
    const signature = signerCloudinary(
      { eager: "w_400,h_300,c_pad|w_260,h_200,c_crop", public_id: "sample_image", timestamp: "1315060510" },
      "abcd",
    );
    expect(signature).toBe("bfd09f95f331f558cbd1320e67aa8d488770583e");
  });

  it("trie les paramètres : l'ordre d'entrée n'a pas d'effet", () => {
    expect(signerCloudinary({ b: "2", a: "1" }, "s")).toBe(signerCloudinary({ a: "1", b: "2" }, "s"));
  });
});

describe("CloudinaryStorageProvider", () => {
  it("envoie un fichier chiffré, signé, en livraison privée — puis le relit à l'identique", async () => {
    const provider = new CloudinaryStorageProvider(config);
    const envois: FormData[] = [];
    vi.stubGlobal("fetch", vi.fn(async (url: string, init: RequestInit) => {
      expect(url).toBe("https://api.cloudinary.com/v1_1/demo/raw/upload");
      envois.push(init.body as FormData);
      return new Response("{}", { status: 200 });
    }));
    await provider.enregistrer("justificatifs/p1-0", Buffer.from("certificat-medical"), "image/jpeg");

    const envoye = envois[0];
    expect(envoye.get("type")).toBe("authenticated");
    expect(envoye.get("public_id")).toBe("justificatifs/p1-0");
    expect(envoye.get("api_key")).toBe("cle-test");
    const signes = { public_id: "justificatifs/p1-0", timestamp: envoye.get("timestamp") as string, type: "authenticated" };
    expect(envoye.get("signature")).toBe(signerCloudinary(signes, "secret-test"));
    const fichier = envoye.get("file") as File;
    expect(fichier.name).toBe("piece"); // sans extension : Cloudinary refuse « .bin » et décale l'identifiant sinon
    const octets = Buffer.from(await fichier.arrayBuffer());
    expect(octets.toString("latin1")).not.toContain("certificat-medical"); // jamais en clair chez Cloudinary

    vi.stubGlobal("fetch", vi.fn(async (url: string) => {
      expect(url).toContain("https://api.cloudinary.com/v1_1/demo/raw/download?");
      expect(new URL(url).searchParams.get("type")).toBe("authenticated");
      return new Response(octets, { status: 200 });
    }));
    const lu = await provider.lire("justificatifs/p1-0");
    expect(lu?.contenu.toString()).toBe("certificat-medical");
    expect(lu?.contentType).toBe("image/jpeg");
  });

  it("renvoie null pour un fichier absent et lève une erreur claire sur un échec d'envoi", async () => {
    const provider = new CloudinaryStorageProvider(config);
    vi.stubGlobal("fetch", vi.fn(async () => new Response("", { status: 404 })));
    expect(await provider.lire("absent")).toBeNull();
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ error: { message: "Invalid Signature abc" } }), { status: 401 })));
    await expect(provider.enregistrer("x", Buffer.from("a"), "image/png")).rejects.toThrow(/Cloudinary \(401\) : Invalid Signature abc/);  // la raison de Cloudinary figure dans le journal
  });
});

describe("StockageAvecRepli", () => {
  const fichier = { contenu: Buffer.from("ancien"), contentType: "image/png" };
  type Faux = { provider: StorageProvider; enregistrer: Mock; lire: Mock; supprimer: Mock };
  const faux = (lire: StorageProvider["lire"], supprimer: StorageProvider["supprimer"] = async () => {}): Faux => {
    const enregistrerEspion = vi.fn(async () => {});
    const lireEspion = vi.fn(lire);
    const supprimerEspion = vi.fn(supprimer);
    return { provider: { enregistrer: enregistrerEspion, lire: lireEspion, supprimer: supprimerEspion }, enregistrer: enregistrerEspion, lire: lireEspion, supprimer: supprimerEspion };
  };

  it("écrit uniquement sur le principal, lit l'ancien en repli", async () => {
    const principal = faux(async () => null);
    const ancien = faux(async () => fichier);
    const stockage = new StockageAvecRepli(principal.provider, ancien.provider);
    await stockage.enregistrer("a", Buffer.from("x"), "image/png");
    expect(principal.enregistrer).toHaveBeenCalled();
    expect(ancien.enregistrer).not.toHaveBeenCalled();
    expect(await stockage.lire("a")).toEqual(fichier);
  });

  it("ne consulte pas l'ancien quand le principal a le fichier, et supprime des deux sans échouer", async () => {
    const principal = faux(async () => ({ contenu: Buffer.from("nouveau"), contentType: "image/png" }));
    const ancien = faux(async () => null, async () => { throw new Error("absent"); });
    const stockage = new StockageAvecRepli(principal.provider, ancien.provider);
    expect((await stockage.lire("a"))?.contenu.toString()).toBe("nouveau");
    expect(ancien.lire).not.toHaveBeenCalled();
    await expect(stockage.supprimer("a")).resolves.toBeUndefined();
    expect(principal.supprimer).toHaveBeenCalled();
  });
});
