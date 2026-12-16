import { Injectable, Logger } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { Interval } from "@nestjs/schedule";
import { In, Repository } from "typeorm";
import { SeanceEntity } from "../planification/entities/seance.entity.js";
import { AvisPushService } from "./avis-push.service.js";
import { AvisService } from "./avis.service.js";
import { combinerDateHeure } from "../pointage/regles.js";
import { ajouterJours, aujourdhui } from "../common/util/dates.js";
import { EtatTraitementsService } from "../systeme/etat-traitements.service.js";

/** Combien de temps avant le début d'une séance la classe et l'enseignant sont prévenus. */
export const RAPPEL_AVANT_SEANCE_MINUTES = 30;

/** Fenêtre des rappels du soir (fiches à rédiger, absences à justifier), en heures locales. */
export const HEURE_RAPPELS_DU_SOIR = 19;
const HEURE_FIN_RAPPELS_DU_SOIR = 22;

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
    private readonly etats: EtatTraitementsService,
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
      this.etats.succes("rappels");
    } catch (erreur) {
      this.etats.echec("rappels", erreur);
      this.logger.warn(`Rappels de séance non envoyés : ${erreur instanceof Error ? erreur.message : String(erreur)}`);
    }
  }

  /**
   * Rappels du soir, à partir de 19 h : au délégué, les fiches de cours du jour pas encore rédigées ; à l'étudiant,
   * ses absences du jour sans justificatif. Relancé tous les quarts d'heure jusqu'à 22 h pour couvrir une séance
   * clôturée tard ; la clé de chaque avis garantit un seul rappel par personne et par jour.
   */
  @Interval(15 * 60_000)
  async rappelsDuSoir(): Promise<void> {
    const heure = new Date().getHours();
    if (heure < HEURE_RAPPELS_DU_SOIR || heure >= HEURE_FIN_RAPPELS_DU_SOIR) return;
    const jour = aujourdhui();
    await this.avisPush.rappelerFichesDuJour(jour);
    await this.avisPush.rappelerJustificatifsDuJour(jour);
  }

  /** Toutes les heures : les avis plus vieux que leur durée de conservation disparaissent. */
  @Interval(60 * 60_000)
  async purger(): Promise<void> {
    await this.avis.purger().catch((erreur) => this.logger.warn(`Purge des avis impossible : ${erreur instanceof Error ? erreur.message : String(erreur)}`));
  }
}
