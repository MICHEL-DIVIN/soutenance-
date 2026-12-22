import { Inject, Injectable, Logger, Optional } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { InjectRepository } from "@nestjs/typeorm";
import { Repository } from "typeorm";
import type { EnvVariables } from "../../../config/env.validation.js";
import { EnvoiSmsEntity, type ObjetSms } from "../../entities/envoi-sms.entity.js";
import { genererId } from "../../../common/util/id-generator.js";
import { SMS_PROVIDER, type SmsProvider } from "./sms-provider.interface.js";
import { numeroAutorise, versE164 } from "./sms-utils.js";
import { SmsNonEnvoyeException } from "../../exceptions.js";

/**
 * Point d'entrée unique pour envoyer un SMS (porte `envoyerSms`/`notifierParents` de `lib/server/notifications.ts`
 * pour la partie « premier essai synchrone » - le drainage périodique des envois en attente/en échec
 * transitoire est ajouté en Phase 3 par `SchedulerModule`).
 *
 * Politique de repli (décision explicite, faute de pouvoir revérifier chaque branche de l'original ligne à
 * ligne) : une passerelle non configurée ou un numéro hors liste d'autorisation démo sont des états « sans
 * effet » attendus en développement - ils sont journalisés puis n'empêchent pas l'appelant de continuer.
 * Un échec RÉEL (passerelle configurée mais l'envoi échoue, définitivement ou non) lève `SmsNonEnvoyeException` :
 * c'est ce que `ComptesService` attrape pour annuler la création d'un compte enseignant si le mot de passe
 * temporaire n'a pas pu être transmis.
 */
const DELAIS_REPRISE_MS = [30_000, 120_000, 600_000]; // 30s, 2min, 10min - identique à lib/server/notifications.ts
const TENTATIVES_MAX = 4;

/** Objets dont le texte porte un secret réutilisable (code OTP, mot de passe temporaire) : leur contenu est
 * effacé une fois l'envoi terminal. Les autres (absence, régularisation, message libre, compte, changement de
 * téléphone) ne sont que des communications opérationnelles - les effacer romprait l'historique consulté par
 * la Scolarité (dossier étudiant) sans réduire aucun risque, puisqu'ils ne contiennent aucun secret. */
const OBJETS_SENSIBLES: readonly ObjetSms[] = ["code_verification", "mot_de_passe_temporaire"];

@Injectable()
export class SmsGatewayService {
  private readonly logger = new Logger(SmsGatewayService.name);

  constructor(
    @InjectRepository(EnvoiSmsEntity) private readonly envois: Repository<EnvoiSmsEntity>,
    private readonly config: ConfigService<EnvVariables, true>,
    @Optional() @Inject(SMS_PROVIDER) private readonly fournisseur: SmsProvider | null,
  ) {}

  /** Après un envoi terminal, efface le numéro et le texte - mais seulement pour les objets qui portent un
   * secret (voir OBJETS_SENSIBLES) ; les autres restent lisibles pour l'historique de la Scolarité. */
  private effacerContenu(envoi: EnvoiSmsEntity): void {
    if (!OBJETS_SENSIBLES.includes(envoi.objet)) return;
    envoi.destinataire = "[effacé]";
    envoi.message = "[effacé]";
  }

  async envoyer(destinataire: string, message: string, objet: ObjetSms, etudiantId: string | null = null): Promise<void> {
    const numero = versE164(destinataire);
    const envoi = this.envois.create({ id: genererId("sms"), destinataire: numero ?? destinataire, message, objet, etudiantId });

    if (!numero) {
      envoi.statut = "echec";
      envoi.erreur = "Numéro de téléphone invalide.";
      this.effacerContenu(envoi);
      await this.envois.save(envoi);
      throw new SmsNonEnvoyeException(envoi.erreur);
    }

    if (!numeroAutorise(numero, this.config.get("CIRAS_SMS_DESTINATAIRES_AUTORISES", { infer: true }))) {
      envoi.statut = "bloque";
      this.effacerContenu(envoi);
      await this.envois.save(envoi);
      this.logger.warn("SMS bloqué (hors liste d'autorisation démo).");
      return;
    }

    if (!this.fournisseur) {
      // Contrairement aux autres branches terminales, le contenu n'est PAS effacé ici : rien n'a quitté
      // l'application (aucun appel réseau), donc pas de surface de fuite externe à limiter - et c'est
      // précisément l'état attendu en développement/CI (voir le commentaire de classe), où cette ligne,
      // déjà chiffrée au repos, reste le seul moyen d'observer un OTP/mot de passe temporaire.
      envoi.statut = "non_configure";
      await this.envois.save(envoi);
      this.logger.warn("SMS non envoyé : passerelle non configurée.");
      return;
    }

    const resultat = await this.fournisseur.envoyer(numero, message, envoi.id);
    if (resultat.ok) {
      envoi.statut = "envoye";
      envoi.envoyeLe = new Date();
      envoi.idExterne = resultat.idExterne;
      this.effacerContenu(envoi);
      await this.envois.save(envoi);
      return;
    }

    envoi.tentatives = 1;
    envoi.erreur = resultat.erreur;
    envoi.statut = resultat.definitif ? "echec" : "en_attente";
    envoi.prochaineTentative = resultat.definitif ? null : new Date(Date.now() + DELAIS_REPRISE_MS[0]);
    if (resultat.definitif) this.effacerContenu(envoi);
    await this.envois.save(envoi);
    throw new SmsNonEnvoyeException(resultat.erreur);
  }

  /**
   * Envoi différé, pour les envois en nombre (import de la liste des inscriptions) : rien n'est envoyé
   * pendant la requête, la ligne part `en_attente` et `drainer` l'expédie au prochain passage. Mêmes états
   * terminaux qu'`envoyer` pour un numéro invalide, hors liste démo ou une passerelle absente.
   */
  async mettreEnFile(destinataire: string, message: string, objet: ObjetSms, etudiantId: string | null = null): Promise<void> {
    const numero = versE164(destinataire);
    const envoi = this.envois.create({ id: genererId("sms"), destinataire: numero ?? destinataire, message, objet, etudiantId });
    if (!numero) {
      envoi.statut = "echec";
      envoi.erreur = "Numéro de téléphone invalide.";
      this.effacerContenu(envoi);
    } else if (!numeroAutorise(numero, this.config.get("CIRAS_SMS_DESTINATAIRES_AUTORISES", { infer: true }))) {
      envoi.statut = "bloque";
      this.effacerContenu(envoi);
    } else if (!this.fournisseur) {
      envoi.statut = "non_configure";
    } else {
      envoi.statut = "en_attente";
      envoi.prochaineTentative = new Date();
    }
    await this.envois.save(envoi);
  }

  /**
   * Drainage périodique (voir `SchedulerModule`, appelé toutes les 5s) : reprend les envois `en_attente` dont
   * la prochaine tentative est due, avec le même barème de recul que l'original `[30s, 2min, 10min]`, jusqu'à
   * `TENTATIVES_MAX` essais avant abandon définitif.
   */
  async drainer(): Promise<void> {
    if (!this.fournisseur) return; // rien à drainer sans passerelle configurée
    const maintenant = new Date();
    const enAttente = await this.envois.find({ where: { statut: "en_attente" } });

    for (const envoi of enAttente) {
      if (envoi.prochaineTentative && envoi.prochaineTentative > maintenant) continue;

      const resultat = await this.fournisseur.envoyer(envoi.destinataire, envoi.message, envoi.id);
      if (resultat.ok) {
        envoi.statut = "envoye";
        envoi.envoyeLe = maintenant;
        envoi.idExterne = resultat.idExterne;
        envoi.prochaineTentative = null;
        this.effacerContenu(envoi);
      } else {
        envoi.tentatives += 1;
        envoi.erreur = resultat.erreur;
        if (resultat.definitif || envoi.tentatives >= TENTATIVES_MAX) {
          envoi.statut = "echec";
          envoi.prochaineTentative = null;
          this.effacerContenu(envoi);
        } else {
          const delai = DELAIS_REPRISE_MS[Math.min(envoi.tentatives - 1, DELAIS_REPRISE_MS.length - 1)];
          envoi.prochaineTentative = new Date(maintenant.getTime() + delai);
        }
      }
      await this.envois.save(envoi);
    }
  }
}
