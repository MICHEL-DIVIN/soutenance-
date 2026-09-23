import { Injectable } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { Repository } from "typeorm";
import { SessionEntity } from "../entities/session.entity.js";
import type { ClientSession } from "../entities/enums.js";
import { hacherJeton, nouveauJeton } from "../securite.js";
import { genererId } from "../../common/util/id-generator.js";

const DUREE_SESSION_MS = 7 * 24 * 60 * 60 * 1000;

@Injectable()
export class SessionService {
  constructor(@InjectRepository(SessionEntity) private readonly sessions: Repository<SessionEntity>) {}

  /** Retourne le jeton EN CLAIR (à renvoyer une seule fois au client) — seul son hash est persisté. */
  async creer(utilisateurId: string, client: ClientSession): Promise<{ jeton: string; session: SessionEntity }> {
    const jeton = nouveauJeton();
    const session = this.sessions.create({
      id: genererId("ses"),
      tokenHash: hacherJeton(jeton),
      utilisateurId,
      client,
      expiresAt: new Date(Date.now() + DUREE_SESSION_MS),
    });
    await this.sessions.save(session);
    return { jeton, session };
  }

  /** `null` si le jeton est absent, expiré, ou si le compte n'est plus actif (suspendu, etc.). */
  async resoudre(jetonBrut: string): Promise<SessionEntity | null> {
    const session = await this.sessions.findOne({
      where: { tokenHash: hacherJeton(jetonBrut) },
      relations: { utilisateur: true },
    });
    if (!session) return null;
    if (session.expiresAt.getTime() < Date.now()) return null;
    if (session.utilisateur.statutCompte !== "actif") return null;
    return session;
  }

  /** Déconnexion : supprime uniquement la session courante. */
  async supprimerParJeton(jetonBrut: string): Promise<void> {
    await this.sessions.delete({ tokenHash: hacherJeton(jetonBrut) });
  }

  /** Changement/réinitialisation de mot de passe, suspension : invalide TOUTES les sessions de l'utilisateur. */
  async supprimerToutesDe(utilisateurId: string): Promise<void> {
    await this.sessions.delete({ utilisateurId });
  }
}
