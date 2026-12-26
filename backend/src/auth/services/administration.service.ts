import { Injectable, Logger } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { DataSource, Repository } from "typeorm";
import { UtilisateurEntity } from "../../identity/entities/utilisateur.entity.js";
import { EnseignantEntity } from "../../identity/entities/enseignant.entity.js";
import { EtudiantEntity } from "../../identity/entities/etudiant.entity.js";
import { PersonnelAdministratifEntity } from "../../identity/entities/personnel-administratif.entity.js";
import { AdministrateurEntity } from "../../identity/entities/administrateur.entity.js";
import type { FonctionAdministrative } from "../../identity/entities/enums.js";
import { typeDe, type TypeUtilisateur } from "../../identity/profil.js";
import { SequenceService } from "../../common/services/sequence.service.js";
import { genererId } from "../../common/util/id-generator.js";
import { aujourdhui } from "../../common/util/dates.js";
import { codeDivision, formaterMatriculePersonnel } from "../../dossier/matricule.js";
import { ConflitException, IntrouvableException, InvalideException } from "../../common/exceptions/domain-exception.js";
import { deriverRoles, type Role } from "../roles.js";
import { erreurFormatTelephone, hacherMotDePasse, normaliserTelephone } from "../securite.js";
import { etudiantsExpires } from "../expiration-compte.js";
import { genererMotDePasseTemporaire } from "./comptes.service.js";
import { SessionService } from "./session.service.js";
import { SmsGatewayService } from "./sms/sms-gateway.service.js";
import { JournalService, decrireCompte, libelleRoleAdministratif, type AuteurAction } from "../../systeme/journal.service.js";
import type { ClientSession } from "../entities/enums.js";

export type SessionVue = { id: string; client: ClientSession; ouverteLe: string; expireLe: string };

export type CompteVue = {
  id: string;
  type: TypeUtilisateur;
  nom: string;
  prenom: string;
  identifiant: string;
  roles: Role[];
  /** Service d'un membre du personnel, ou rôle administratif cumulé par un enseignant. */
  fonction: string | null;
  statutCompte: string;
  /** Étudiant dont l'année d'inscription est terminée sans réinscription (RG-COMPTE-EXP). */
  expire: boolean;
  dernierAcces: string | null;
};

/**
 * Espace de l'administrateur : les comptes et les droits, rien du métier. Il ne voit ni présences, ni notes de
 * séance, ni justificatifs ; il ne fait ni appel ni inscription. Chaque action est la seule voie pour ce qu'elle
 * fait : avant lui, les comptes de la division de la scolarité et de la division des affaires pédagogiques ne se créaient que par script
 * (limite n° 3 du cahier des charges).
 */
@Injectable()
export class AdministrationService {
  private readonly logger = new Logger(AdministrationService.name);

  constructor(
    @InjectRepository(UtilisateurEntity) private readonly utilisateurs: Repository<UtilisateurEntity>,
    @InjectRepository(EnseignantEntity) private readonly enseignants: Repository<EnseignantEntity>,
    @InjectRepository(PersonnelAdministratifEntity) private readonly personnel: Repository<PersonnelAdministratifEntity>,
    private readonly dataSource: DataSource,
    private readonly sequences: SequenceService,
    private readonly sessions: SessionService,
    private readonly sms: SmsGatewayService,
    private readonly journal: JournalService,
  ) {}

  /** Tous les comptes, tous types confondus. Noms chiffrés au repos : filtre et tri en mémoire, comme ailleurs. */
  async listerComptes(recherche?: string): Promise<CompteVue[]> {
    const [tous, expires] = await Promise.all([this.utilisateurs.find(), etudiantsExpires(this.dataSource.manager, aujourdhui())]);
    const m = recherche?.trim().toLowerCase();
    const filtres = !m ? tous : tous.filter((u) => u.nom.toLowerCase().includes(m) || u.prenom.toLowerCase().includes(m) || u.identifiant.toLowerCase().includes(m));
    return filtres
      .sort((a, b) => a.nom.localeCompare(b.nom) || a.prenom.localeCompare(b.prenom))
      .map((u) => ({
        id: u.id,
        type: typeDe(u),
        nom: u.nom,
        prenom: u.prenom,
        identifiant: u.identifiant,
        roles: deriverRoles(u),
        fonction: u instanceof PersonnelAdministratifEntity ? u.fonction : u instanceof EnseignantEntity ? u.roleAdministratif : null,
        statutCompte: u.statutCompte,
        expire: u instanceof EtudiantEntity && expires.has(u.id),
        dernierAcces: u.dernierAcces ? u.dernierAcces.toISOString() : null,
      }));
  }

  /**
   * Crée le compte d'un membre de la division de la scolarité ou de la division des affaires pédagogiques. Matricule de connexion
   * « DAP-MB-01-26 » (division, initiales, numéro dans la division, année) ; mot de passe temporaire envoyé par SMS, à changer à la première connexion. Même règle
   * que pour un enseignant : si le SMS ne part pas, la création est annulée.
   */
  async creerPersonnel(donnees: { nom: string; prenom: string; contact: string; fonction: FonctionAdministrative }, auteur: AuteurAction): Promise<{ identifiant: string }> {
    const contact = normaliserTelephone(donnees.contact);
    const erreurNumero = erreurFormatTelephone(contact);
    if (erreurNumero) throw new InvalideException(erreurNumero);
    const motDePasseTemporaire = genererMotDePasseTemporaire();

    const identifiant = await this.dataSource.transaction(async (manager) => {
      if (await manager.getRepository(UtilisateurEntity).exists({ where: { contact } })) {
        throw new ConflitException("Ce numéro de téléphone est déjà associé à un compte.");
      }
      const division = codeDivision(donnees.fonction);
      const n = await this.sequences.prochaineValeur(manager, `personnel_${division}`);
      const identifiant = formaterMatriculePersonnel(division, donnees.nom, donnees.prenom, n, Number(aujourdhui().slice(0, 4)));
      await manager.save(
        manager.create(PersonnelAdministratifEntity, {
          id: genererId("usr"),
          identifiant,
          nom: donnees.nom,
          prenom: donnees.prenom,
          contact,
          fonction: donnees.fonction,
          motDePasseHash: await hacherMotDePasse(motDePasseTemporaire),
          motDePasseAChanger: true,
          statutCompte: "actif",
        }),
      );
      return identifiant;
    });

    try {
      await this.sms.envoyer(contact, `Eduka : votre identifiant est ${identifiant}, mot de passe temporaire ${motDePasseTemporaire}.`, "mot_de_passe_temporaire", null);
    } catch (erreur) {
      await this.personnel.delete({ identifiant });
      this.logger.warn(`Création du compte ${identifiant} annulée : SMS non envoyé.`);
      throw erreur;
    }
    await this.journal.noter(auteur, "compte_cree", `${identifiant} (${donnees.prenom} ${donnees.nom})`, donnees.fonction === "Direction" ? "Division des affaires pédagogiques" : "Division de la scolarité et des examens");
    return { identifiant };
  }

  /** Donne ou retire à un enseignant un rôle administratif (cumul sur le même compte). Effet à la requête suivante. */
  async attribuerRole(enseignantId: string, roleAdministratif: FonctionAdministrative | null, auteur: AuteurAction): Promise<CompteVue> {
    const enseignant = await this.enseignants.findOne({ where: { id: enseignantId } });
    if (!enseignant) throw new IntrouvableException("Enseignant introuvable.");
    const avant = enseignant.roleAdministratif;
    enseignant.roleAdministratif = roleAdministratif;
    await this.enseignants.save(enseignant);
    this.sessions.oublier(enseignant.id);
    if (avant !== roleAdministratif) await this.journal.noter(auteur, "role_modifie", decrireCompte(enseignant), `${libelleRoleAdministratif(avant)} → ${libelleRoleAdministratif(roleAdministratif)}`);
    const [vue] = (await this.listerComptes(enseignant.identifiant)).filter((c) => c.id === enseignant.id);
    return vue;
  }

  /** Suspend n'importe quel compte, sauf un compte administrateur : personne ne doit pouvoir fermer la seule
   * porte d'entrée de la gestion des comptes. Toutes ses sessions sont coupées. */
  async suspendre(id: string, auteur: AuteurAction): Promise<void> {
    const compte = await this.trouver(id);
    if (compte instanceof AdministrateurEntity) throw new ConflitException("Un compte administrateur ne peut pas être suspendu depuis l'application.");
    if (compte.statutCompte === "suspendu") return;
    compte.statutCompte = "suspendu";
    await this.utilisateurs.save(compte);
    await this.sessions.supprimerToutesDe(compte.id);
    await this.journal.noter(auteur, "compte_suspendu", decrireCompte(compte));
  }

  async reactiver(id: string, auteur: AuteurAction): Promise<void> {
    const compte = await this.trouver(id);
    if (compte.statutCompte !== "suspendu") throw new ConflitException("Seul un compte suspendu peut être réactivé.");
    compte.statutCompte = "actif";
    await this.utilisateurs.save(compte);
    await this.journal.noter(auteur, "compte_reactive", decrireCompte(compte));
  }

  /** Sessions ouvertes d'un compte. Le jeton n'est jamais renvoyé, seulement l'identifiant de la session. */
  async sessionsDe(id: string): Promise<SessionVue[]> {
    const compte = await this.trouver(id);
    return (await this.sessions.listerDe(compte.id)).map((s) => ({ id: s.id, client: s.client, ouverteLe: s.creeLe.toISOString(), expireLe: s.expiresAt.toISOString() }));
  }

  async fermerSession(id: string, sessionId: string, auteur: AuteurAction): Promise<void> {
    const compte = await this.trouver(id);
    if (!(await this.sessions.supprimerSession(compte.id, sessionId))) throw new IntrouvableException("Session introuvable ou déjà fermée.");
    await this.journal.noter(auteur, "session_fermee", decrireCompte(compte));
  }

  async fermerSessions(id: string, auteur: AuteurAction): Promise<void> {
    const compte = await this.trouver(id);
    await this.sessions.supprimerToutesDe(compte.id);
    await this.journal.noter(auteur, "sessions_fermees", decrireCompte(compte));
  }

  /**
   * RG43 : nouveau mot de passe temporaire pour un enseignant ou un membre du personnel, envoyé par SMS à son
   * numéro et à changer à la connexion suivante ; toutes ses sessions sont fermées. L'étudiant passe par
   * « mot de passe oublié », l'administrateur par le script. Si le SMS ne part pas, rien ne change.
   */
  async reinitialiserMotDePasse(id: string, auteur: AuteurAction): Promise<void> {
    const compte = await this.trouver(id);
    if (!(compte instanceof EnseignantEntity) && !(compte instanceof PersonnelAdministratifEntity)) {
      throw new ConflitException("Seul le mot de passe d'un enseignant ou d'un membre du personnel se réinitialise ici.");
    }
    if (!compte.contact) throw new ConflitException("Ce compte n'a pas de numéro de téléphone : le mot de passe ne peut pas lui être envoyé.");
    const ancien = { motDePasseHash: compte.motDePasseHash, motDePasseAChanger: compte.motDePasseAChanger };
    const motDePasseTemporaire = genererMotDePasseTemporaire();
    await this.utilisateurs.update({ id: compte.id }, { motDePasseHash: await hacherMotDePasse(motDePasseTemporaire), motDePasseAChanger: true });
    try {
      await this.sms.envoyer(compte.contact, `Eduka : votre mot de passe a été réinitialisé. Identifiant ${compte.identifiant}, mot de passe temporaire ${motDePasseTemporaire}.`, "mot_de_passe_temporaire", null);
    } catch (erreur) {
      await this.utilisateurs.update({ id: compte.id }, ancien);
      throw erreur;
    }
    await this.sessions.supprimerToutesDe(compte.id);
    await this.journal.noter(auteur, "mot_de_passe_reinitialise", decrireCompte(compte), "mot de passe temporaire envoyé par SMS");
  }

  private async trouver(id: string): Promise<UtilisateurEntity> {
    const compte = await this.utilisateurs.findOne({ where: { id } });
    if (!compte) throw new IntrouvableException("Compte introuvable.");
    return compte;
  }
}

