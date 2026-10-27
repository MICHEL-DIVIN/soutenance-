import { Injectable, Logger } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { Interval } from "@nestjs/schedule";
import { In, Repository } from "typeorm";
import { SeanceEntity } from "../planification/entities/seance.entity.js";
import { AvisPushService } from "./avis-push.service.js";
import { AvisService } from "./avis.service.js";
import { combinerDateHeure } from "../pointage/regles.js";
import { ajouterJours, aujourdhui } from "../common/util/dates.js";

/** Combien de temps avant le début d'une séance la classe et l'enseignant sont prévenus. */
export const RAPPEL_AVANT_SEANCE_MINUTES = 30;

/**
 * Notifications automatiques déclenchées par l'horloge, pas par une action : le rappel d'une séance qui commence
 * bientôt. Chaque minute, les séances prévues dans la prochaine demi-heure sont rappelées à leurs étudiants et à
 * leur enseignant ; la clé de l'avis (`rappel:<séance>`) garantit un seul rappel par personne, même si le serveur
 * redémarre ou si deux instances tournent.
 */
@Injectable()
export class RappelsService {
  private readonly logger = new Logger(RappelsService.name);

  constructor(
    @InjectRepository(SeanceEntity) private readonly seances: Repository<SeanceEntity>,
    private readonly avisPush: AvisPushService,
    private readonly avis: AvisService,
  ) {}

  @Interval(60_000)
  async rappeler(): Promise<void> {
    try {
      const maintenant = new Date();
      const jour = aujourdhui();
      // Aujourd'hui et demain : une séance de 00h15 est rappelée la veille au soir.
      const candidates = await this.seances.find({ where: { statut: "prevue", date: In([jour, ajouterJours(jour, 1)]) }, select: { id: true, date: true, heureDebut: true } });
      for (const s of candidates) {
        const reste = (combinerDateHeure(s.date, s.heureDebut).getTime() - maintenant.getTime()) / 60_000;
        if (reste <= 0 || reste > RAPPEL_AVANT_SEANCE_MINUTES || (await this.avis.existe(`rappel:${s.id}`))) continue;
        await this.avisPush.rappelSeance(s.id, Math.ceil(reste));
      }
    } catch (erreur) {
      this.logger.warn(`Rappels de séance non envoyés : ${erreur instanceof Error ? erreur.message : String(erreur)}`);
    }
  }

  /** Toutes les heures : les avis plus vieux que leur durée de conservation disparaissent. */
  @Interval(60 * 60_000)
  async purger(): Promise<void> {
    await this.avis.purger().catch((erreur) => this.logger.warn(`Purge des avis impossible : ${erreur instanceof Error ? erreur.message : String(erreur)}`));
  }
}
