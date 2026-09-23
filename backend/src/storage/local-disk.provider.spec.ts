import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { readFile, rm } from "node:fs/promises";
import { resolve } from "node:path";
import { LocalDiskStorageProvider } from "./local-disk.provider.js";

const provider = new LocalDiskStorageProvider();

beforeAll(() => {
  process.env.CIRAS_CLE_CHIFFREMENT ??= "r0lDxvr-nez6GydVGW9xiqV9PVSPtu7-fcFsbqNQH3I";
});

afterAll(async () => {
  await rm(resolve(process.cwd(), "storage-local"), { recursive: true, force: true });
});

describe("LocalDiskStorageProvider", () => {
  it("écrit puis relit un fichier avec son type de contenu", async () => {
    await provider.enregistrer("presences/test-1.pdf", Buffer.from("contenu"), "application/pdf");
    const lu = await provider.lire("presences/test-1.pdf");
    expect(lu?.contenu.toString()).toBe("contenu");
    expect(lu?.contentType).toBe("application/pdf");
  });

  it("chiffre réellement le contenu sur disque (jamais le clair tel quel)", async () => {
    await provider.enregistrer("presences/chiffre.pdf", Buffer.from("donnee-sensible"), "application/pdf");
    const brut = await readFile(resolve(process.cwd(), "storage-local", "presences", "chiffre.pdf"));
    expect(brut.toString("latin1")).not.toContain("donnee-sensible");
  });

  it("renvoie null pour un fichier absent", async () => {
    expect(await provider.lire("presences/inexistant.pdf")).toBeNull();
  });

  it("supprime un fichier existant", async () => {
    await provider.enregistrer("presences/a-supprimer.pdf", Buffer.from("x"), "application/pdf");
    await provider.supprimer("presences/a-supprimer.pdf");
    expect(await provider.lire("presences/a-supprimer.pdf")).toBeNull();
  });

  it("refuse une tentative d'évasion du dossier racine via ../..", async () => {
    await expect(provider.enregistrer("../../etc/passwd", Buffer.from("x"), "text/plain")).rejects.toThrow(/invalide/);
  });
});
