import { createHash } from "node:crypto";
import { Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import type { EnvVariables } from "../config/env.validation.js";
import { chiffrerOctets, dechiffrerOctets } from "../common/util/chiffrement.js";
import { depaqueterAvecType, empaqueterAvecType } from "./empaquetage.js";
import type { StorageProvider } from "./storage-provider.interface.js";

const DELAI_MAX_MS = 20_000;
const TYPE_LIVRAISON = "authenticated";
const NOM_FICHIER_ENVOYE = "piece";

/**
 * Signature des appels à l'API Cloudinary : paramètres triés par nom, joints en `nom=valeur&…`, suivis du
 * secret, puis SHA-1 en hexadécimal. `file`, `cloud_name`, `resource_type` et `api_key` n'y entrent jamais.
 * Exportée pour être testée contre le vecteur de la documentation officielle.
 */
export function signerCloudinary(parametres: Record<string, string>, secret: string): string {
  const aSigner = Object.keys(parametres)
    .sort()
    .map((cle) => `${cle}=${parametres[cle]}`)
    .join("&");
  return createHash("sha1").update(aSigner + secret).digest("hex");
}

/**
 * Cloudinary, via son API REST (pas de SDK : même approche « fetch nu » que Supabase et les fournisseurs SMS).
 *
 * Les justificatifs sont souvent des certificats médicaux : on garde le chiffrement AES-256-GCM appliqué avant
 * l'envoi, exactement comme pour Supabase. Cloudinary ne reçoit donc que des octets opaques, stockés en `raw`
 * avec livraison `authenticated` (aucune URL publique ne peut exister) ; la lecture passe par le serveur, qui
 * télécharge via l'API signée, déchiffre et renvoie le fichier à l'ayant droit.
 */
@Injectable()
export class CloudinaryStorageProvider implements StorageProvider {
  constructor(private readonly config: ConfigService<EnvVariables, true>) {}

  private identifiants(): { cloud: string; cle: string; secret: string } {
    return {
      cloud: this.config.get("CLOUDINARY_CLOUD_NAME", { infer: true }) ?? "",
      cle: this.config.get("CLOUDINARY_API_KEY", { infer: true }) ?? "",
      secret: this.config.get("CLOUDINARY_API_SECRET", { infer: true }) ?? "",
    };
  }

  /** La raison donnée par Cloudinary (« Invalid Signature », « Resource not found »…), pour le journal du serveur
   * uniquement : l'utilisateur, lui, ne reçoit qu'un message générique. Jamais de secret dedans. */
  private async raison(reponse: Response): Promise<string> {
    const corps = await reponse.text().catch(() => "");
    try {
      return (JSON.parse(corps) as { error?: { message?: string } }).error?.message ?? corps.slice(0, 300);
    } catch {
      return corps.slice(0, 300);
    }
  }

  private async appeler(url: string, init: RequestInit): Promise<Response> {
    const controleur = new AbortController();
    const minuteur = setTimeout(() => controleur.abort(), DELAI_MAX_MS);
    try {
      return await fetch(url, { ...init, signal: controleur.signal });
    } finally {
      clearTimeout(minuteur);
    }
  }

  /** `chemin` devient le `public_id` : il ne porte jamais d'extension (le contenu est de toute façon opaque). */
  async enregistrer(chemin: string, contenu: Buffer, contentType: string): Promise<void> {
    const { cloud, cle, secret } = this.identifiants();
    const timestamp = String(Math.floor(Date.now() / 1000));
    const signes = { public_id: chemin, timestamp, type: TYPE_LIVRAISON };
    const formulaire = new FormData();
    // Nom de fichier SANS extension : Cloudinary refuse certaines extensions (« resources with extension bin are
    // not allowed »), et en ajoute une autre à l'identifiant (la relecture par `public_id` ne trouve plus rien).
    formulaire.append("file", new Blob([new Uint8Array(chiffrerOctets(empaqueterAvecType(contentType, contenu)))], { type: "application/octet-stream" }), NOM_FICHIER_ENVOYE);
    for (const [nom, valeur] of Object.entries(signes)) formulaire.append(nom, valeur);
    formulaire.append("api_key", cle);
    formulaire.append("signature", signerCloudinary(signes, secret));
    // `overwrite` reste à sa valeur par défaut côté raw/authenticated, mais le chemin est de toute façon unique.
    const reponse = await this.appeler(`https://api.cloudinary.com/v1_1/${cloud}/raw/upload`, { method: "POST", body: formulaire });
    if (!reponse.ok) throw new Error(`Échec de l'envoi vers Cloudinary (${reponse.status}) : ${await this.raison(reponse)}`);
  }

  async lire(chemin: string): Promise<{ contenu: Buffer; contentType: string } | null> {
    const { cloud, cle, secret } = this.identifiants();
    const timestamp = String(Math.floor(Date.now() / 1000));
    const signes = { public_id: chemin, timestamp, type: TYPE_LIVRAISON };
    const requete = new URLSearchParams({ ...signes, api_key: cle, signature: signerCloudinary(signes, secret) });
    const reponse = await this.appeler(`https://api.cloudinary.com/v1_1/${cloud}/raw/download?${requete.toString()}`, { method: "GET" });
    if (reponse.status === 404) return null;
    if (!reponse.ok) throw new Error(`Échec de la lecture depuis Cloudinary (${reponse.status}) : ${await this.raison(reponse)}`);
    return depaqueterAvecType(dechiffrerOctets(Buffer.from(await reponse.arrayBuffer())));
  }

  async supprimer(chemin: string): Promise<void> {
    const { cloud, cle, secret } = this.identifiants();
    const timestamp = String(Math.floor(Date.now() / 1000));
    const signes = { public_id: chemin, timestamp, type: TYPE_LIVRAISON };
    const corps = new URLSearchParams({ ...signes, api_key: cle, signature: signerCloudinary(signes, secret) });
    await this.appeler(`https://api.cloudinary.com/v1_1/${cloud}/raw/destroy`, { method: "POST", body: corps });
  }
}
