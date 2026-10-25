import type { StorageProvider } from "./storage-provider.interface.js";

/**
 * Pendant et après un changement de fournisseur : les nouveaux fichiers vont au fournisseur principal, mais
 * les anciens restent là où ils ont été écrits. La lecture essaie donc le principal puis, si le fichier n'y est
 * pas, l'ancien ; la suppression vise les deux (un fichier absent n'est pas une erreur). Rien à migrer.
 */
export class StockageAvecRepli implements StorageProvider {
  constructor(
    private readonly principal: StorageProvider,
    private readonly ancien: StorageProvider,
  ) {}

  enregistrer(chemin: string, contenu: Buffer, contentType: string): Promise<void> {
    return this.principal.enregistrer(chemin, contenu, contentType);
  }

  async lire(chemin: string): Promise<{ contenu: Buffer; contentType: string } | null> {
    return (await this.principal.lire(chemin)) ?? this.ancien.lire(chemin);
  }

  async supprimer(chemin: string): Promise<void> {
    await Promise.allSettled([this.principal.supprimer(chemin), this.ancien.supprimer(chemin)]);
  }
}
