import { Inject, Injectable, Logger } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { In, Repository } from "typeorm";
import { Expo, type ExpoPushMessage, type ExpoPushTicket } from "expo-server-sdk";
import { JetonPushEntity, type PlateformePush } from "./entities/jeton-push.entity.js";
import { AvisService } from "./avis.service.js";
import { genererId } from "../common/util/id-generator.js";
import { InvalideException } from "../common/exceptions/domain-exception.js";

/** Contenu d'une notification push. `lien` reprend les chemins des notifications in-app (`GET /notifications`) :
 * l'application mobile les traduit vers ses écrans, pour ouvrir la bonne page au toucher. `cle`, quand elle est
 * donnée, rend l'avis unique par personne (un rappel de séance ne part qu'une fois). */
export type MessagePush = { titre: string; corps: string; lien: string; type: string; cle?: string };

/**
 * Point de sortie vers le service d'envoi. En production, Expo Push (qui relaie vers FCM sur Android et APNs
 * sur iOS) ; dans les tests, un faux transport qui enregistre les messages sans rien envoyer. Les tickets
 * renvoyés sont alignés sur les messages, dans le même ordre.
 */
export interface TransportPush {
  envoyer(messages: ExpoPushMessage[]): Promise<ExpoPushTicket[]>;
}
export const TRANSPORT_PUSH = Symbol("TRANSPORT_PUSH");

export class TransportExpo implements TransportPush {
  private readonly expo: Expo;

  constructor(accessToken?: string) {
    this.expo = new Expo({ accessToken: accessToken || undefined });
  }

  async envoyer(messages: ExpoPushMessage[]): Promise<ExpoPushTicket[]> {
    const tickets: ExpoPushTicket[] = [];
    // Expo limite chaque requête à 100 messages : `chunkPushNotifications` découpe en conséquence.
    for (const lot of this.expo.chunkPushNotifications(messages)) tickets.push(...(await this.expo.sendPushNotificationsAsync(lot)));
    return tickets;
  }
}

/**
 * Notifications push vers les applications mobiles (étudiant, enseignant). Complète les notifications in-app,
 * calculées à la demande, et les SMS aux parents : le push prévient sans que l'application soit ouverte.
 *
 * `envoyer` ne lève jamais d'erreur et s'appelle sans attendre (`void`) : un envoi qui échoue ne doit bloquer
 * ni un pointage, ni une décision, ni une clôture. Un téléphone désinstallé ou déconnecté côté Expo
 * (`DeviceNotRegistered`) voit son jeton supprimé.
 */
@Injectable()
export class PushService {
  private readonly logger = new Logger(PushService.name);

  constructor(
    @InjectRepository(JetonPushEntity) private readonly jetons: Repository<JetonPushEntity>,
    @Inject(TRANSPORT_PUSH) private readonly transport: TransportPush,
    private readonly avis: AvisService,
  ) {}

  /** Enregistre (ou ré-associe) le jeton d'un téléphone, rattaché à la session courante. */
  async enregistrer(utilisateurId: string, sessionId: string, jeton: string, plateforme: PlateformePush): Promise<void> {
    if (!Expo.isExpoPushToken(jeton)) throw new InvalideException("Jeton de notification invalide.");
    const maintenant = new Date();
    // Un même téléphone qui change de compte ou de session garde une seule ligne : la dernière connexion gagne.
    await this.jetons
      .createQueryBuilder()
      .insert()
      .into(JetonPushEntity)
      .values({ id: genererId("jpu"), jeton, utilisateurId, sessionId, plateforme, vuLe: maintenant })
      .orUpdate(["utilisateurId", "sessionId", "plateforme", "vuLe"], ["jeton"])
      .execute();
  }

  async retirer(utilisateurId: string, jeton: string): Promise<void> {
    await this.jetons.delete({ utilisateurId, jeton });
  }

  async envoyer(utilisateurIds: string[], message: MessagePush): Promise<void> {
    try {
      let ids = [...new Set(utilisateurIds.filter(Boolean))];
      if (ids.length === 0) return;
      // L'avis est d'abord inscrit dans l'historique de chacun (visible dans l'application même téléphone éteint).
      // Un avis à clé déjà envoyé à quelqu'un n'est ni réinscrit ni repoussé.
      ids = await this.avis.noter(ids, message);
      if (ids.length === 0) return;
      const jetons = (await this.jetons.find({ where: { utilisateurId: In(ids) }, select: { jeton: true } })).map((j) => j.jeton).filter((j) => Expo.isExpoPushToken(j));
      if (jetons.length === 0) return;

      const messages: ExpoPushMessage[] = jetons.map((to) => ({
        to,
        title: message.titre,
        body: message.corps,
        data: { lien: message.lien, type: message.type },
        sound: "default",
        priority: "high",
        channelId: "default",
      }));
      const tickets = await this.transport.envoyer(messages);

      const morts = tickets.flatMap((t, i) => (t.status === "error" && t.details?.error === "DeviceNotRegistered" ? [jetons[i]] : []));
      if (morts.length) await this.jetons.delete({ jeton: In(morts) });
      const echecs = tickets.filter((t) => t.status === "error").length - morts.length;
      if (echecs > 0) this.logger.warn(`${echecs} notification(s) push refusée(s) par Expo (${message.type}).`);
    } catch (erreur) {
      this.logger.warn(`Envoi push impossible (${message.type}) : ${erreur instanceof Error ? erreur.message : String(erreur)}`);
    }
  }
}
