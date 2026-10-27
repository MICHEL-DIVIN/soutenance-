import { Injectable, Logger } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { createHash } from "node:crypto";
import { IsNull, MoreThan, Not, Repository } from "typeorm";
import { AvisEntity, TYPE_MARQUEUR_LU } from "./entities/avis.entity.js";
import type { MessagePush } from "./push.service.js";
import { genererId } from "../common/util/id-generator.js";

/** Durée pendant laquelle un avis reste consultable dans l'application. */
export const JOURS_CONSERVATION_AVIS = 30;
const NB_MAX_AVIS = 50;

/** Empreinte stable d'une notification calculée : change dès que son texte change (« 3 » devient « 4 »). */
export function empreinte(texte: string, lien: string): string {
  return `etat:${createHash("sha1").update(`${texte}|${lien}`).digest("hex").slice(0, 16)}`;
}

/**
 * Historique des avis et état de lecture. Les avis eux-mêmes sont inscrits par `PushService.envoyer` ; ce service
 * les relit pour l'application, les marque lus et purge les anciens.
 */
@Injectable()
export class AvisService {
  private readonly logger = new Logger(AvisService.name);

  constructor(@InjectRepository(AvisEntity) private readonly avis: Repository<AvisEntity>) {}

  /** Inscrit l'avis chez chaque destinataire et renvoie ceux à qui il reste à l'envoyer (un avis à clé déjà noté
   * chez quelqu'un est ignoré). Si l'inscription échoue, on pousse quand même : la notification prime. */
  async noter(utilisateurIds: string[], message: MessagePush): Promise<string[]> {
    try {
      const resultat = await this.avis
        .createQueryBuilder()
        .insert()
        .into(AvisEntity)
        .values(
          utilisateurIds.map((utilisateurId) => ({
            id: genererId("avi"),
            utilisateurId,
            type: message.type,
            titre: message.titre,
            corps: message.corps,
            lien: message.lien,
            cle: message.cle ?? null,
          })),
        )
        .orIgnore()
        .returning(["utilisateurId"])
        .execute();
      return (resultat.raw as { utilisateurId: string }[]).map((l) => l.utilisateurId);
    } catch (erreur) {
      this.logger.warn(`Avis (${message.type}) non inscrit dans l'historique : ${erreur instanceof Error ? erreur.message : String(erreur)}`);
      return utilisateurIds;
    }
  }

  /** Vrai si un avis de cette clé existe déjà (chez au moins une personne) : évite de recalculer les destinataires. */
  async existe(cle: string): Promise<boolean> {
    return this.avis.exists({ where: { cle } });
  }

  /** Les avis récents de la personne, du plus récent au plus ancien (les marqueurs « lu » n'en sont pas). */
  lister(utilisateurId: string): Promise<AvisEntity[]> {
    const depuis = new Date(Date.now() - JOURS_CONSERVATION_AVIS * 24 * 3600_000);
    return this.avis.find({
      where: { utilisateurId, type: Not(TYPE_MARQUEUR_LU), creeLe: MoreThan(depuis) },
      order: { creeLe: "DESC" },
      take: NB_MAX_AVIS,
    });
  }

  /** Empreintes déjà lues parmi celles demandées (notifications calculées). */
  async empreintesLues(utilisateurId: string, empreintes: string[]): Promise<Set<string>> {
    if (empreintes.length === 0) return new Set();
    const lignes = await this.avis
      .createQueryBuilder("a")
      .select("a.cle", "cle")
      .where("a.utilisateurId = :utilisateurId", { utilisateurId })
      .andWhere("a.type = :type", { type: TYPE_MARQUEUR_LU })
      .andWhere("a.cle IN (:...empreintes)", { empreintes })
      .getRawMany<{ cle: string }>();
    return new Set(lignes.map((l) => l.cle));
  }

  /** Tout ce que la personne voit est lu : ses avis, et les notifications calculées dont on donne les empreintes. */
  async marquerLus(utilisateurId: string, empreintes: string[]): Promise<void> {
    await this.avis.update({ utilisateurId, type: Not(TYPE_MARQUEUR_LU), luLe: IsNull() }, { luLe: new Date() });
    if (empreintes.length === 0) return;
    await this.avis
      .createQueryBuilder()
      .insert()
      .into(AvisEntity)
      .values(empreintes.map((cle) => ({ id: genererId("avi"), utilisateurId, type: TYPE_MARQUEUR_LU, titre: "", corps: "", lien: "", cle, luLe: new Date() })))
      .orIgnore()
      .execute();
  }

  /** Purge : avis et marqueurs plus vieux que la durée de conservation. */
  async purger(): Promise<void> {
    await this.avis.query(`DELETE FROM "avis" WHERE "creeLe" < now() - ($1 || ' days')::interval`, [String(JOURS_CONSERVATION_AVIS)]);
  }
}
