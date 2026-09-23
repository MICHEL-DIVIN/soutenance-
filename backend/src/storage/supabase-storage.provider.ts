import { Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import type { EnvVariables } from "../config/env.validation.js";
import { chiffrerOctets, dechiffrerOctets } from "../common/util/chiffrement.js";
import type { StorageProvider } from "./storage-provider.interface.js";

const DELAI_MAX_MS = 15_000;

/** Empaquette le vrai content-type À L'INTÉRIEUR du contenu chiffré (préfixe `longueur(1) || type || octets`) :
 * le bucket ne voit jamais rien de significatif, ni le contenu ni le type réel du fichier — contrairement au
 * `Content-Type` HTTP de l'upload, que Supabase Storage renvoie tel quel à la lecture. */
function empaqueterAvecType(contentType: string, contenu: Buffer): Buffer {
  const typeOctets = Buffer.from(contentType, "utf8");
  if (typeOctets.length > 255) throw new Error("Content-type trop long à empaqueter (max 255 octets).");
  return Buffer.concat([Buffer.from([typeOctets.length]), typeOctets, contenu]);
}

function depaqueterAvecType(charge: Buffer): { contenu: Buffer; contentType: string } {
  const longueur = charge[0];
  return { contentType: charge.subarray(1, 1 + longueur).toString("utf8"), contenu: charge.subarray(1 + longueur) };
}

/** Bucket privé Supabase Storage, via son API REST (pas de SDK — même approche « fetch nu » que les
 * fournisseurs SMS, pour ne pas ajouter de dépendance lourde pour trois appels HTTP). */
@Injectable()
export class SupabaseStorageProvider implements StorageProvider {
  constructor(private readonly config: ConfigService<EnvVariables, true>) {}

  private url(chemin: string): string {
    const base = this.config.get("SUPABASE_URL", { infer: true });
    const bucket = this.config.get("SUPABASE_STORAGE_BUCKET", { infer: true });
    return `${base}/storage/v1/object/${bucket}/${chemin}`;
  }

  private entetes(): Record<string, string> {
    const cle = this.config.get("SUPABASE_SERVICE_ROLE_KEY", { infer: true });
    return { Authorization: `Bearer ${cle}`, apikey: cle ?? "" };
  }

  async enregistrer(chemin: string, contenu: Buffer, contentType: string): Promise<void> {
    const controleur = new AbortController();
    const minuteur = setTimeout(() => controleur.abort(), DELAI_MAX_MS);
    try {
      // POST crée ; on interdit l'écrasement silencieux d'un justificatif existant (x-upsert: false, défaut).
      const reponse = await fetch(this.url(chemin), {
        method: "POST",
        // Type générique côté bucket : le vrai content-type est empaqueté dans le contenu chiffré lui-même.
        headers: { ...this.entetes(), "Content-Type": "application/octet-stream" },
        body: new Uint8Array(chiffrerOctets(empaqueterAvecType(contentType, contenu))),
        signal: controleur.signal,
      });
      if (!reponse.ok) throw new Error(`Échec de l'envoi vers Supabase Storage (${reponse.status}).`);
    } finally {
      clearTimeout(minuteur);
    }
  }

  async lire(chemin: string): Promise<{ contenu: Buffer; contentType: string } | null> {
    const controleur = new AbortController();
    const minuteur = setTimeout(() => controleur.abort(), DELAI_MAX_MS);
    try {
      const reponse = await fetch(this.url(chemin), { headers: this.entetes(), signal: controleur.signal });
      if (reponse.status === 404) return null;
      if (!reponse.ok) throw new Error(`Échec de la lecture depuis Supabase Storage (${reponse.status}).`);
      return depaqueterAvecType(dechiffrerOctets(Buffer.from(await reponse.arrayBuffer())));
    } finally {
      clearTimeout(minuteur);
    }
  }

  async supprimer(chemin: string): Promise<void> {
    const controleur = new AbortController();
    const minuteur = setTimeout(() => controleur.abort(), DELAI_MAX_MS);
    try {
      await fetch(this.url(chemin), { method: "DELETE", headers: this.entetes(), signal: controleur.signal });
    } finally {
      clearTimeout(minuteur);
    }
  }
}
