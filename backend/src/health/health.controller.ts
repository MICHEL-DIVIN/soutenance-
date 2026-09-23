import { Controller, Get, HttpCode, HttpStatus, Logger, ServiceUnavailableException } from "@nestjs/common";
import { InjectDataSource } from "@nestjs/typeorm";
import type { DataSource } from "typeorm";
import { Public } from "../common/decorators/public.decorator.js";

/**
 * Vérifie que l'application répond ET que la connexion à Postgres (Supabase) fonctionne réellement — pas
 * seulement que le process Node est vivant. C'est le point de sortie de la Phase 0 : une fois ce endpoint
 * déployé sur Render et vert, les risques d'environnement/réseau/TLS entre Render et Supabase sont purgés
 * avant de construire quoi que ce soit dessus.
 */
@Controller("health")
export class HealthController {
  private readonly logger = new Logger(HealthController.name);

  constructor(@InjectDataSource() private readonly dataSource: DataSource) {}

  @Public()
  @Get()
  @HttpCode(HttpStatus.OK)
  async verifier() {
    try {
      await this.dataSource.query("select 1");
    } catch (erreur) {
      this.logger.error("Échec de la connexion à la base de données", erreur instanceof Error ? erreur.stack : erreur);
      throw new ServiceUnavailableException({ statut: "indisponible", base: "deconnectee" });
    }
    return { statut: "ok", base: "connectee" };
  }
}
