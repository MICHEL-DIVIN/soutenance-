import { Injectable, Logger } from "@nestjs/common";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { dirname, join, normalize, resolve, sep } from "node:path";
import { chiffrerOctets, dechiffrerOctets } from "../common/util/chiffrement.js";
import type { StorageProvider } from "./storage-provider.interface.js";

const RACINE = resolve(process.cwd(), "storage-local");

/**
 * Repli de développement/test quand Supabase Storage n'est pas configuré (`SUPABASE_URL`/
 * `SUPABASE_SERVICE_ROLE_KEY` absents) - jamais utilisé en production : le système de fichiers de Render est
 * éphémère, c'est précisément pour ça que `SupabaseStorageProvider` existe (voir `main.ts`, avertissement au
 * démarrage si ce repli est actif hors développement).
 */
@Injectable()
export class LocalDiskStorageProvider implements StorageProvider {
  private readonly logger = new Logger(LocalDiskStorageProvider.name);

  /** Empêche toute évasion du dossier racine via un chemin construit à partir d'une entrée utilisateur. */
  private cheminSur(chemin: string): string {
    const cible = normalize(join(RACINE, chemin));
    if (!cible.startsWith(RACINE + sep) && cible !== RACINE) {
      throw new Error(`Chemin de stockage invalide : ${chemin}`);
    }
    return cible;
  }

  async enregistrer(chemin: string, contenu: Buffer, contentType: string): Promise<void> {
    const cible = this.cheminSur(chemin);
    await mkdir(dirname(cible), { recursive: true });
    await writeFile(cible, chiffrerOctets(contenu));
    await writeFile(`${cible}.meta`, JSON.stringify({ contentType }));
    this.logger.debug(`Fichier écrit localement (chiffré) : ${chemin}`);
  }

  async lire(chemin: string): Promise<{ contenu: Buffer; contentType: string } | null> {
    try {
      const cible = this.cheminSur(chemin);
      const [brut, meta] = await Promise.all([readFile(cible), readFile(`${cible}.meta`, "utf-8")]);
      return { contenu: dechiffrerOctets(brut), contentType: (JSON.parse(meta) as { contentType: string }).contentType };
    } catch {
      return null;
    }
  }

  async supprimer(chemin: string): Promise<void> {
    const cible = this.cheminSur(chemin);
    await rm(cible, { force: true });
    await rm(`${cible}.meta`, { force: true });
  }
}
