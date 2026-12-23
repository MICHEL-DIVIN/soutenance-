import { Injectable, Logger } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { Interval } from "@nestjs/schedule";
import { DataSource, Repository } from "typeorm";
import { SeanceEntity } from "../planification/entities/seance.entity.js";
import { PointageService } from "../pointage/services/pointage.service.js";
import { SmsGatewayService } from "../auth/services/sms/sms-gateway.service.js";
import { combinerDateHeure } from "../pointage/regles.js";
import { EtatTraitementsService } from "../systeme/etat-traitements.service.js";
import { SystemeService } from "../systeme/systeme.service.js";
import { ConservationService } from "../systeme/conservation.service.js";

/**
 * Porte `lib/server/planificateur.ts` : l'acteur « Système » du modèle de cas d'utilisation. Contrairement à
 * l'original, qui déclenchait AUSSI cette logique de façon opportuniste sur chaque requête entrante
 * (`facade.ts`), ici seul l'intervalle déclenche - changement de comportement assumé (voir le plan de
 * migration) : interroger Postgres est bien moins coûteux que relire tout un fichier JSON, la fenêtre de 5s
 * suffit largement sans ce doublon.
 *
 * Il n'y a plus de rotation de QR à faire tourner ici (CU9 hors ligne) : depuis que le QR est un jeton HMAC
 * dérivé de `(secretSeance, tranche temporelle)`, il n'existe plus d'état mutable à réécrire en base - voir
 * `PointageService.construireReponseQR` et `pointage/regles.ts`.
 */
@Injectable()
export class SchedulerService {
  private readonly logger = new Logger(SchedulerService.name);

  /** Fixe l'instant où la base est devenue injoignable (coupure réseau, DNS, etc.), pour ne journaliser la
   * trace complète qu'une fois par panne - pas à chaque tick de 5s tant qu'elle dure, et un message de
   * rétablissement quand elle se termine. */
  private baseIndisponibleDepuis: Date | null = null;

  constructor(
    @InjectRepository(SeanceEntity) private readonly seances: Repository<SeanceEntity>,
    private readonly pointage: PointageService,
    private readonly sms: SmsGatewayService,
    private readonly dataSource: DataSource,
    private readonly etats: EtatTraitementsService,
    private readonly systeme: SystemeService,
    private readonly conservation: ConservationService,
  ) {}

  /** RG45 : toutes les 15 minutes, fait la sauvegarde du jour si elle manque (à partir de 2 h). Le passage
   * fréquent rattrape une nuit où le serveur était arrêté ou redémarrait ; la sauvegarde n'est faite qu'une fois. */
  @Interval(15 * 60_000)
  async sauvegarder(): Promise<void> {
    try {
      const resultat = await this.systeme.sauvegardeAutomatique();
      if (resultat !== "trop_tot") this.etats.succes("sauvegarde");
      if (resultat === "faite") this.logger.log("Sauvegarde automatique du jour déposée.");
    } catch (erreur) {
      this.etats.echec("sauvegarde", erreur);
      this.logger.error("Échec de la sauvegarde automatique.", erreur instanceof Error ? erreur.stack : erreur);
    }
  }

  /** Toutes les heures : supprime les sessions expirées et les codes de vérification utilisés ou expirés depuis
   * plus d'un jour. Ils ne servent plus à rien (une session expirée est déjà refusée) et s'accumulaient sans fin. */
  @Interval(60 * 60_000)
  async purger(): Promise<void> {
    try {
      await this.dataSource.query(`DELETE FROM "sessions" WHERE "expiresAt" < now()`);
      await this.dataSource.query(`DELETE FROM "codes_verification" WHERE "expireA" < now() - interval '1 day'`);
      this.etats.succes("purge");
    } catch (erreur) {
      this.etats.echec("purge", erreur);
      this.logger.error("Échec de la purge des sessions et codes expirés.", erreur instanceof Error ? erreur.stack : erreur);
    }
  }

  /** Loi n° 29-2019 : chaque heure, purge une fois par jour (à partir de 3 h) les données personnelles de plus d'un an.
   * Le passage horaire rattrape une nuit où le serveur était arrêté ; une purge en échec est retentée l'heure suivante. */
  @Interval(60 * 60_000)
  async purgerDonneesAnciennes(): Promise<void> {
    try {
      const bilan = await this.conservation.purgerSiNecessaire();
      if (!bilan) return;
      const echecs = Object.entries(bilan.echecs);
      if (echecs.length === 0) this.etats.succes("conservation");
      else this.etats.echec("conservation", new Error(echecs.map(([purge, message]) => `${purge} : ${message}`).join(" ; ")));
    } catch (erreur) {
      this.etats.echec("conservation", erreur);
      this.logger.error("Échec de la purge des données de plus d'un an.", erreur instanceof Error ? erreur.stack : erreur);
    }
  }

  /** CU19, chaque minute : envoie les récapitulatifs d'absences restés en attente d'une classe dont la journée
   * est finie sans clôture pour les déclencher (dernière séance annulée ou jamais démarrée). La clôture de la
   * dernière séance du jour les envoie déjà ; ce passage n'est qu'un filet. */
  @Interval(60_000)
  async envoyerRecapitulatifsAbsences(): Promise<void> {
    try {
      const envoyes = await this.pointage.envoyerTousLesRecapitulatifsEnAttente();
      if (envoyes > 0) this.logger.log(`${envoyes} récapitulatif(s) d'absences envoyé(s) aux parents.`);
    } catch (erreur) {
      this.logger.error("Échec de l'envoi des récapitulatifs d'absences en attente.", erreur instanceof Error ? erreur.stack : erreur);
    }
  }

  @Interval(5_000)
  async executer(): Promise<void> {
    await this.cloturerSeancesEchues()
      .then(() => this.etats.succes("cloture_seances"))
      .catch((erreur) => {
        this.etats.echec("cloture_seances", erreur);
        this.signalerBaseIndisponible(erreur);
      });
    await this.sms
      .drainer()
      .then(() => this.etats.succes("file_sms"))
      .catch((erreur) => {
        this.etats.echec("file_sms", erreur);
        this.logger.error("Échec du drainage de la file SMS.", erreur instanceof Error ? erreur.stack : erreur);
      });
  }

  private signalerBaseIndisponible(erreur: unknown): void {
    if (this.baseIndisponibleDepuis) return; // panne déjà en cours : pas de nouvelle trace tant qu'elle dure
    this.baseIndisponibleDepuis = new Date();
    this.logger.error("Relevé des séances à clôturer impossible (base indisponible).", erreur instanceof Error ? erreur.stack : erreur);
  }

  /** CU13 : clôture, à l'heure de fin PRÉVUE de la séance (déterministe), pas à l'heure du tick. Résilient à
   * un enseignant hors ligne : ne dépend que de l'état déjà en base. */
  private async cloturerSeancesEchues(): Promise<void> {
    const enCours = await this.seances.find({ where: { statut: "en_cours" }, relations: { emploiDuTemps: true } });
    if (this.baseIndisponibleDepuis) {
      this.logger.log(`Base de nouveau joignable après ${Math.round((Date.now() - this.baseIndisponibleDepuis.getTime()) / 1000)}s d'indisponibilité.`);
      this.baseIndisponibleDepuis = null;
    }
    const maintenant = new Date();

    for (const seance of enCours) {
      if (combinerDateHeure(seance.date, seance.heureFin) > maintenant) continue;
      try {
        await this.pointage.cloturer(seance.id, null);
      } catch (erreur) {
        this.logger.error(`Échec de la clôture automatique de la séance ${seance.id}.`, erreur instanceof Error ? erreur.stack : erreur);
      }
    }
  }
}
