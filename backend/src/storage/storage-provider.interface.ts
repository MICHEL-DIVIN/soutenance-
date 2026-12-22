export const STORAGE_PROVIDER = Symbol("STORAGE_PROVIDER");

/** Port de stockage des fichiers (justificatifs, CU17) - voir `SupabaseStorageProvider`/`LocalDiskStorageProvider`. */
export interface StorageProvider {
  enregistrer(chemin: string, contenu: Buffer, contentType: string): Promise<void>;
  /** `null` si le fichier n'existe pas. */
  lire(chemin: string): Promise<{ contenu: Buffer; contentType: string } | null>;
  supprimer(chemin: string): Promise<void>;
}
