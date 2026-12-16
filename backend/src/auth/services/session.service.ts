import { Injectable } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { MoreThan, Repository } from "typeorm";
import { SessionEntity } from "../entities/session.entity.js";
import type { ClientSession } from "../entities/enums.js";
import { hacherJeton, nouveauJeton } from "../securite.js";
import { genererId } from "../../common/util/id-generator.js";
import { aujourdhui } from "../../common/util/dates.js";
import { EtudiantEntity } from "../../identity/entities/etudiant.entity.js";
import { compteEtudiantExpire } from "../expiration-compte.js";

const DUREE_SESSION_MS = 7 * 24 * 60 * 60 * 1000;

/**
 * Session web volontairement courte. Le web tourne souvent sur une TABLETTE DE SALLE partagée qui enchaîne les
 * enseignants : une session de 7 jours laisserait le prof suivant entrer dans l'espace du précédent. Cette durée
 * n'est qu'un filet entre « se connecter » et « démarrer la séance » : au démarrage, `ajusterExpiration` recale
 * l'expiration sur la fin réelle du cours + 15 min. Le mobile (téléphone personnel) garde `DUREE_SESSION_MS`.
 */
const DUREE_SESSION_WEB_MS = 2 * 60 * 60 * 1000;

/**
 * Cache mémoire des sessions résolues. Chaque requête authentifiée commençait par une lecture en base
 * (session + utilisateur), soit un aller-retour de plus avant même de toucher aux données. Pendant cette courte
 * durée, un jeton déjà résolu est réutilisé tel quel.
 *
 * Sûreté : le cache ne survit pas à un changement qui doit couper l'accès. La déconnexion, le changement de mot de
 * passe, la suspension ou la réinitialisation d'un compte passent toutes par `supprimerParJeton` /
 * `supprimerToutesDe`, qui vident aussi le cache ; l'expiration de la session est revérifiée à chaque requête.
 * Une modification de profil (téléphone, etc.) peut mettre au plus `DUREE_CACHE_MS` à être vue par l'API.
 * Valable pour une seule instance du serveur ; avec plusieurs instances, la durée courte borne l'écart.
 */
const DUREE_CACHE_MS = 15_000;
const TAILLE_MAX_CACHE = 1_000;
type EntreeCache = { session: SessionEntity; valideJusqua: number };

@Injectable()
export class SessionService {
  private readonly cache = new Map<string, EntreeCache>();

  constructor(@InjectRepository(SessionEntity) private readonly sessions: Repository<SessionEntity>) {}

  /** Retourne le jeton EN CLAIR (à renvoyer une seule fois au client) - seul son hash est persisté. */
  async creer(utilisateurId: string, client: ClientSession): Promise<{ jeton: string; session: SessionEntity }> {
    const jeton = nouveauJeton();
    const dureeMs = client === "web" ? DUREE_SESSION_WEB_MS : DUREE_SESSION_MS;
    const session = this.sessions.create({
      id: genererId("ses"),
      tokenHash: hacherJeton(jeton),
      utilisateurId,
      client,
      expiresAt: new Date(Date.now() + dureeMs),
    });
    await this.sessions.save(session);
    return { jeton, session };
  }

  /**
   * Recale l'expiration d'une session existante (session web d'une tablette de salle calée sur la fin du cours).
   * Vide l'entrée de cache correspondante pour que la nouvelle échéance soit prise en compte immédiatement.
   */
  async ajusterExpiration(sessionId: string, expiresAt: Date): Promise<void> {
    for (const [cle, entree] of this.cache) if (entree.session.id === sessionId) this.cache.delete(cle);
    await this.sessions.update({ id: sessionId }, { expiresAt });
  }

  /** `null` si le jeton est absent, expiré, ou si le compte n'est plus actif (suspendu, compte étudiant expiré, etc.). */
  async resoudre(jetonBrut: string): Promise<SessionEntity | null> {
    const tokenHash = hacherJeton(jetonBrut);
    const maintenant = Date.now();

    const memoire = this.cache.get(tokenHash);
    if (memoire && memoire.valideJusqua > maintenant) {
      // L'expiration de la session reste vérifiée à chaque requête, même quand la lecture vient du cache.
      if (memoire.session.expiresAt.getTime() < maintenant) {
        this.cache.delete(tokenHash);
        return null;
      }
      return copie(memoire.session);
    }

    const session = await this.sessions.findOne({ where: { tokenHash }, relations: { utilisateur: true } });
    if (!session) return null;
    if (session.expiresAt.getTime() < maintenant) return null;
    if (session.utilisateur.statutCompte !== "actif") return null;
    // RG-COMPTE-EXP : une session ouverte avant la fin de l'année ne survit pas à l'expiration du compte.
    if (session.utilisateur instanceof EtudiantEntity && (await compteEtudiantExpire(this.sessions.manager, session.utilisateurId, aujourdhui()))) return null;

    if (this.cache.size >= TAILLE_MAX_CACHE) this.purgerCache(maintenant);
    // On range une copie : un contrôleur qui modifierait l'utilisateur de sa requête ne doit pas altérer le cache.
    this.cache.set(tokenHash, { session: copie(session), valideJusqua: maintenant + DUREE_CACHE_MS });
    return session;
  }

  /** Retire les entrées périmées ; si le cache reste plein (rafale de jetons distincts), le vide entièrement. */
  private purgerCache(maintenant: number): void {
    for (const [cle, entree] of this.cache) if (entree.valideJusqua <= maintenant) this.cache.delete(cle);
    if (this.cache.size >= TAILLE_MAX_CACHE) this.cache.clear();
  }

  /** Droits modifiés (rôle administratif donné ou retiré) : les sessions restent ouvertes mais sont relues en base
   * dès la requête suivante, sans attendre la fin du cache. */
  oublier(utilisateurId: string): void {
    for (const [cle, entree] of this.cache) if (entree.session.utilisateurId === utilisateurId) this.cache.delete(cle);
  }

  /** Déconnexion : supprime uniquement la session courante. */
  async supprimerParJeton(jetonBrut: string): Promise<void> {
    const tokenHash = hacherJeton(jetonBrut);
    this.cache.delete(tokenHash);
    await this.sessions.delete({ tokenHash });
  }

  /** Sessions encore valables d'un compte, de la plus récente à la plus ancienne (CU46). */
  async listerDe(utilisateurId: string): Promise<SessionEntity[]> {
    return this.sessions.find({ where: { utilisateurId, expiresAt: MoreThan(new Date()) }, order: { creeLe: "DESC" } });
  }

  /** Ferme une session précise d'un compte (téléphone perdu, tablette oubliée) ; `false` si elle n'existe pas. */
  async supprimerSession(utilisateurId: string, sessionId: string): Promise<boolean> {
    for (const [cle, entree] of this.cache) if (entree.session.id === sessionId) this.cache.delete(cle);
    const resultat = await this.sessions.delete({ id: sessionId, utilisateurId });
    return (resultat.affected ?? 0) > 0;
  }

  /** Changement/réinitialisation de mot de passe, suspension : invalide TOUTES les sessions de l'utilisateur. */
  async supprimerToutesDe(utilisateurId: string): Promise<void> {
    this.oublier(utilisateurId);
    await this.sessions.delete({ utilisateurId });
  }
}

/** Copie de la session et de son utilisateur en conservant la classe (`deriverRoles` s'appuie sur `instanceof`). */
function copie(session: SessionEntity): SessionEntity {
  const clone = Object.assign(Object.create(Object.getPrototypeOf(session)), session) as SessionEntity;
  clone.utilisateur = Object.assign(Object.create(Object.getPrototypeOf(session.utilisateur)), session.utilisateur);
  return clone;
}
