import { Injectable, Logger } from "@nestjs/common";
import { PushService } from "../../push/push.service.js";
import { AppareilConnuEntity } from "../entities/appareil-connu.entity.js";
import { appareilDeConnexion } from "../appareil.js";
import { genererId } from "../../common/util/id-generator.js";

type AppareilConnexion = { empreinte: string; description: string };
import { InjectRepository } from "@nestjs/typeorm";
import { DataSource, In, Repository } from "typeorm";
import { UtilisateurEntity } from "../../identity/entities/utilisateur.entity.js";
import { EtudiantEntity } from "../../identity/entities/etudiant.entity.js";
import { PersonnelAdministratifEntity } from "../../identity/entities/personnel-administratif.entity.js";
import { AdministrateurEntity } from "../../identity/entities/administrateur.entity.js";
import { compteEtudiantExpire } from "../expiration-compte.js";
import { profilDe, type ProfilSession, type SituationEtudiant } from "../../identity/profil.js";
import { AnneeAcademiqueEntity } from "../../planification/entities/annee-academique.entity.js";
import { InscriptionEntity } from "../../dossier/entities/inscription.entity.js";
import { BureauDeClasseEntity } from "../../dossier/entities/bureau-de-classe.entity.js";
import { lireMatricule, normaliserIdentifiant } from "../../dossier/matricule.js";
import { periodeCourante } from "../../planification/regles.js";
import { aujourdhui } from "../../common/util/dates.js";
import { deriverRoles, type Role } from "../roles.js";
import { SessionService } from "./session.service.js";
import { OtpService } from "./otp.service.js";
import { SmsGatewayService } from "./sms/sms-gateway.service.js";
import {
  erreurFormatTelephone,
  erreurRobustesse,
  hacherMotDePasse,
  normaliserTelephone,
  verifierMotDePasse,
} from "../securite.js";
import type { ClientSession } from "../entities/enums.js";
import { CompteExpireException, CompteNonActiveException, CompteSuspenduException, ClientNonAutoriseException, CodeInvalideException, IdentifiantsIncorrectsException } from "../exceptions.js";
import { InvalideException } from "../../common/exceptions/domain-exception.js";

export type ResultatConnexion = { profil: ProfilSession; roles: Role[]; jeton: string; client: ClientSession };

@Injectable()
export class AuthService {
  constructor(
    @InjectRepository(UtilisateurEntity) private readonly utilisateurs: Repository<UtilisateurEntity>,
    @InjectRepository(EtudiantEntity) private readonly etudiants: Repository<EtudiantEntity>,
    private readonly dataSource: DataSource,
    private readonly sessions: SessionService,
    private readonly otp: OtpService,
    private readonly sms: SmsGatewayService,
    private readonly push: PushService,
  ) {}

  private readonly logger = new Logger(AuthService.name);

  async connexion(identifiant: string, motDePasse: string, client: ClientSession, appareil?: AppareilConnexion): Promise<ResultatConnexion> {
    const utilisateur = await this.trouverParIdentifiant(identifiant);
    if (!utilisateur) throw new IdentifiantsIncorrectsException();
    if (utilisateur.statutCompte === "en_attente_activation") throw new CompteNonActiveException();
    if (utilisateur.connexionBloqueeJusqua && utilisateur.connexionBloqueeJusqua.getTime() > Date.now()) throw new IdentifiantsIncorrectsException();
    if (!utilisateur.motDePasseHash || !(await verifierMotDePasse(motDePasse, utilisateur.motDePasseHash))) {
      await this.enregistrerEchecConnexion(utilisateur.id);
      throw new IdentifiantsIncorrectsException();
    }
    if (utilisateur.statutCompte === "suspendu") throw new CompteSuspenduException();
    // RG-COMPTE-EXP : vérifié après le mot de passe, pour ne rien révéler d'un compte à qui ne le connaît pas.
    if (utilisateur instanceof EtudiantEntity && (await compteEtudiantExpire(this.dataSource.manager, utilisateur.id, aujourdhui()))) throw new CompteExpireException();
    // Le personnel administratif et l'administrateur travaillent sur le web uniquement.
    if (client === "mobile" && (utilisateur instanceof PersonnelAdministratifEntity || utilisateur instanceof AdministrateurEntity)) throw new ClientNonAutoriseException();

    const { jeton } = await this.sessions.creer(utilisateur.id, client);
    utilisateur.echecsConnexion = 0;
    utilisateur.derniereTentativeConnexionEchouee = null;
    utilisateur.connexionBloqueeJusqua = null;
    utilisateur.dernierAcces = new Date();
    await this.utilisateurs.save(utilisateur);
    if (appareil) await this.verifierAppareil(utilisateur.id, appareil, true);

    return { profil: await this.profil(utilisateur), roles: deriverRoles(utilisateur), jeton, client };
  }

  /**
   * Alerte de connexion depuis un nouvel appareil (inspirée des plateformes de vie scolaire) : un appareil jamais
   * vu pour ce compte est mémorisé et, si le compte en connaissait déjà au moins un, le titulaire est prévenu
   * (notification dans l'application et push). Le tout premier appareil n'est jamais signalé. Ne bloque jamais la
   * connexion : une erreur ici est seulement journalisée.
   */
  private async verifierAppareil(utilisateurId: string, appareil: AppareilConnexion, alerter: boolean): Promise<void> {
    try {
      const depot = this.dataSource.getRepository(AppareilConnuEntity);
      const maintenant = new Date();
      const connu = await depot.findOne({ where: { utilisateurId, empreinte: appareil.empreinte } });
      if (connu) {
        await depot.update({ id: connu.id }, { derniereConnexion: maintenant });
        return;
      }
      const dejaConnus = await depot.count({ where: { utilisateurId } });
      await depot.insert({ id: genererId("app"), utilisateurId, empreinte: appareil.empreinte, description: appareil.description, derniereConnexion: maintenant });
      if (!alerter || dejaConnus === 0) return;
      const quand = maintenant.toLocaleString("fr-FR", { weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" });
      void this.push.envoyer([utilisateurId], {
        titre: "Nouvelle connexion à votre compte",
        corps: `Connexion depuis ${appareil.description}, ${quand}. Si ce n'est pas vous, changez votre mot de passe.`,
        lien: "/compte",
        type: "NOUVEL_APPAREIL",
      });
    } catch (erreur) {
      this.logger.warn(`Vérification de l'appareil impossible : ${erreur instanceof Error ? erreur.message : String(erreur)}`);
    }
  }

  /** Profil complet : pour un étudiant, sa classe de l'année en cours et son éventuel mandat au bureau. */
  private async profil(utilisateur: UtilisateurEntity): Promise<ProfilSession> {
    return profilDe(utilisateur, utilisateur instanceof EtudiantEntity ? await this.situationEtudiant(utilisateur.id) : undefined);
  }

  /**
   * Mêmes règles que celles qui autorisent la rédaction des fiches (`SuiviService.delegueSeances` :
   * `InscriptionsService.classeActuelle` + `BureauService.detientUnMandat`) : classe = inscription active ou
   * redoublant de l'année en cours ; délégué = titulaire en exercice (élection la plus récente) du mandat de
   * délégué ou de sous-délégué de cette classe. Lu directement ici, le module Auth n'important pas Dossier.
   */
  private async situationEtudiant(etudiantId: string): Promise<SituationEtudiant> {
    const annees = await this.dataSource.getRepository(AnneeAcademiqueEntity).find();
    const anneeId = periodeCourante(annees, aujourdhui())?.id;
    if (!anneeId) return { estDelegue: false, classeId: null };
    const inscription = await this.dataSource
      .getRepository(InscriptionEntity)
      .findOne({ where: { etudiantId, anneeId, statut: In(["actif", "redoublant"]) } });
    if (!inscription) return { estDelegue: false, classeId: null };
    const bureaux = this.dataSource.getRepository(BureauDeClasseEntity);
    const titulaires = await Promise.all(
      (["delegue", "sous_delegue"] as const).map((role) =>
        bureaux.findOne({ where: { classeId: inscription.classeId, anneeId, role }, order: { dateElection: "DESC" } }),
      ),
    );
    return { estDelegue: titulaires.some((b) => b?.etudiantId === etudiantId), classeId: inscription.classeId };
  }

  /**
   * Frein durable par compte, en plus du throttling par IP. Après cinq échecs, applique un délai progressif
   * (1 s, 2 s, 4 s...) plafonné à 5 min. Une fenêtre de 15 min sans échec remet le compteur à zéro.
   * L'écriture verrouille la ligne pour que des tentatives concurrentes ne puissent pas écraser le compteur.
   */
  private async enregistrerEchecConnexion(utilisateurId: string): Promise<void> {
    await this.dataSource.transaction(async (manager) => {
      const depot = manager.getRepository(UtilisateurEntity);
      const utilisateur = await depot.findOne({ where: { id: utilisateurId }, lock: { mode: "pessimistic_write" } });
      if (!utilisateur) return;

      const maintenant = new Date();
      const fenetreExpiree = !utilisateur.derniereTentativeConnexionEchouee || maintenant.getTime() - utilisateur.derniereTentativeConnexionEchouee.getTime() > 15 * 60_000;
      utilisateur.echecsConnexion = fenetreExpiree ? 1 : utilisateur.echecsConnexion + 1;
      utilisateur.derniereTentativeConnexionEchouee = maintenant;
      const delai = utilisateur.echecsConnexion < 5 ? 0 : Math.min(1_000 * 2 ** Math.min(utilisateur.echecsConnexion - 5, 9), 5 * 60_000);
      utilisateur.connexionBloqueeJusqua = delai ? new Date(maintenant.getTime() + delai) : null;
      await depot.save(utilisateur);
    });
  }

  /** Recherche exacte sans interpréter `%` ou `_` saisis comme des jokers SQL. Un matricule tapé avec des espaces
   * ou sans tirets (« lic info1a ap 01 26 ») est d'abord ramené à sa forme enregistrée (« LIC-INFO1A-AP-01-26 »). */
  private trouverParIdentifiant(identifiant: string): Promise<UtilisateurEntity | null> {
    return this.utilisateurs
      .createQueryBuilder("utilisateur")
      .where("LOWER(utilisateur.identifiant) = LOWER(:identifiant)", { identifiant: normaliserIdentifiant(identifiant) })
      .getOne();
  }

  async deconnexion(jeton: string | null): Promise<void> {
    if (jeton) await this.sessions.supprimerParJeton(jeton);
  }

  async moi(utilisateur: UtilisateurEntity, roles: Role[]): Promise<{ profil: ProfilSession; roles: Role[] }> {
    return { profil: await this.profil(utilisateur), roles };
  }

  /**
   * Le matricule seul suffit (l'étudiant a pu être inscrit sans téléphone) et le compte s'ouvre aussitôt,
   * sans intervention de la Scolarité. Le téléphone utilisé devient l'appareil de pointage ; sa description est
   * gardée. Parades, puisque les matricules se suivent : un compte ne s'active qu'une fois (la mise à jour est
   * conditionnée au statut, deux demandes simultanées ne peuvent pas réussir toutes les deux) ; l'étudiant est
   * prévenu par SMS si son numéro est connu ; et la Scolarité peut annuler une activation signalée
   * (`ComptesService.annulerActivation`).
   */
  /**
   * Le matricule seul ne suffit pas (remarque du directeur de mémoire du 20 déc. 2026). L'étudiant prouve
   * qu'il est bien lui par sa date de naissance, quand son dossier la contient, ou par le code d'activation que la
   * scolarité lui a remis (dossier sans date de naissance, ou date oubliée). Un même message pour toutes les
   * erreurs : il ne dit pas si le matricule existe.
   */
  async activation(
    matricule: string,
    motDePasse: string,
    identifiantAppareil: string,
    appareilDecrit: string,
    preuve: { dateNaissance?: string; code?: string } = {},
  ): Promise<ResultatConnexion> {
    const refus = "Matricule, date de naissance ou code incorrect, ou compte déjà activé.";
    const utilisateur = await this.etudiants.findOne({ where: { matricule: lireMatricule(matricule) ?? matricule.trim().toUpperCase(), statutCompte: "en_attente_activation" } });
    if (!utilisateur) throw new InvalideException(refus);
    const dateOk = !!preuve.dateNaissance && !!utilisateur.dateNaissance && preuve.dateNaissance === utilisateur.dateNaissance;
    const codeOk = !dateOk && !!preuve.code?.trim() && !!(await this.otp.consommer(utilisateur.id, "activation", preuve.code.trim()));
    if (!dateOk && !codeOk) throw new InvalideException(refus);
    if (await compteEtudiantExpire(this.dataSource.manager, utilisateur.id, aujourdhui())) throw new CompteExpireException();

    const erreur = erreurRobustesse(motDePasse);
    if (erreur) throw new InvalideException(erreur);

    const description = appareilDecrit.trim() || "Appareil non décrit";
    const activeLe = new Date();
    const resultat = await this.utilisateurs.update(
      { id: utilisateur.id, statutCompte: "en_attente_activation" },
      { motDePasseHash: await hacherMotDePasse(motDePasse), statutCompte: "actif", identifiantAppareil, appareilDecrit: description, activeLe, motDePasseAChanger: false },
    );
    if (resultat.affected !== 1) throw new InvalideException(refus);
    Object.assign(utilisateur, { statutCompte: "actif", identifiantAppareil, appareilDecrit: description, activeLe, motDePasseAChanger: false });

    if (utilisateur.contact) {
      await this.sms.mettreEnFile(
        utilisateur.contact,
        `Eduka : votre compte ${utilisateur.matricule} vient d'être activé sur ${description}. Si ce n'est pas vous, signalez-le à la scolarité.`,
        "compte",
        utilisateur.id,
      );
    }
    const { jeton } = await this.sessions.creer(utilisateur.id, "mobile");
    // Le téléphone d'activation est le premier appareil connu du compte : mémorisé, jamais signalé.
    await this.verifierAppareil(utilisateur.id, appareilDeConnexion({ identifiantAppareil, appareilDecrit: description }), false);
    return { profil: await this.profil(utilisateur), roles: deriverRoles(utilisateur), jeton, client: "mobile" };
  }

  /** Invalide TOUTES les sessions de l'utilisateur, y compris celle qui vient de faire l'appel. */
  async changerMotDePasse(utilisateur: UtilisateurEntity, actuel: string, nouveau: string): Promise<void> {
    if (!utilisateur.motDePasseHash || !(await verifierMotDePasse(actuel, utilisateur.motDePasseHash))) {
      throw new InvalideException("Mot de passe actuel incorrect.");
    }
    if (actuel === nouveau) throw new InvalideException("Le nouveau mot de passe doit être différent de l'actuel.");
    const erreur = erreurRobustesse(nouveau);
    if (erreur) throw new InvalideException(erreur);

    utilisateur.motDePasseHash = await hacherMotDePasse(nouveau);
    utilisateur.motDePasseAChanger = false;
    await this.utilisateurs.save(utilisateur);
    await this.sessions.supprimerToutesDe(utilisateur.id);
  }

  /**
   * étape 1 : toujours le même message générique (pas d'énumération de compte), sauf pour le cas
   * `en_attente_activation` qui redirige explicitement vers l'activation mobile - comportement identique à
   * l'original, assumé tel quel dans le plan de migration.
   */
  async motDePasseOublie(identifiant: string, contact: string): Promise<void> {
    const utilisateur = await this.trouverParIdentifiant(identifiant);
    if (!utilisateur?.contact || normaliserTelephone(utilisateur.contact) !== normaliserTelephone(contact)) return;
    if (utilisateur.statutCompte === "en_attente_activation") {
      throw new InvalideException("Ce compte n'est pas encore activé : utilisez l'activation depuis l'application mobile.");
    }
    if (utilisateur.statutCompte !== "actif") return;

    const code = await this.otp.creer(utilisateur.id, "reinitialisation");
    await this.sms.envoyer(utilisateur.contact, `Eduka : votre code de réinitialisation est ${code} (valable 10 minutes).`, "code_verification", null);
  }

  async motDePasseOublieConfirmation(identifiant: string, code: string, nouveau: string): Promise<void> {
    const utilisateur = await this.trouverParIdentifiant(identifiant);
    if (!utilisateur) throw new CodeInvalideException();

    const ligne = await this.otp.consommer(utilisateur.id, "reinitialisation", code);
    if (!ligne) throw new CodeInvalideException();

    const erreur = erreurRobustesse(nouveau);
    if (erreur) throw new InvalideException(erreur);

    utilisateur.motDePasseHash = await hacherMotDePasse(nouveau);
    utilisateur.motDePasseAChanger = false;
    await this.utilisateurs.save(utilisateur);
    await this.sessions.supprimerToutesDe(utilisateur.id);
  }

  /** étape 1 : envoie un code au NOUVEAU numéro (pas à l'ancien) pour prouver qu'il est joignable. */
  async telephone(utilisateur: UtilisateurEntity, nouveauContact: string): Promise<void> {
    const erreur = erreurFormatTelephone(nouveauContact);
    if (erreur) throw new InvalideException(erreur);

    const existant = await this.utilisateurs.findOne({ where: { contact: normaliserTelephone(nouveauContact) } });
    if (existant && existant.id !== utilisateur.id) throw new InvalideException("Ce numéro est déjà utilisé par un autre compte.");

    const code = await this.otp.creer(utilisateur.id, "telephone", normaliserTelephone(nouveauContact));
    await this.sms.envoyer(nouveauContact, `Eduka : votre code de confirmation est ${code} (valable 10 minutes).`, "code_verification", null);
  }

  /** étape 2 : sécurise en avertissant l'ANCIEN numéro que le compte vient de changer de téléphone. */
  async telephoneConfirmation(utilisateur: UtilisateurEntity, code: string): Promise<void> {
    const ligne = await this.otp.consommer(utilisateur.id, "telephone", code);
    if (!ligne || !ligne.nouveauContact) throw new CodeInvalideException();

    const ancienContact = utilisateur.contact;
    utilisateur.contact = ligne.nouveauContact;
    await this.utilisateurs.save(utilisateur);
    // Premier numéro (étudiant inscrit sans téléphone) : il n'y a personne à prévenir.
    if (!ancienContact) return;
    await this.sms.envoyer(ancienContact, "Eduka : le numéro de téléphone de votre compte vient d'être modifié. Si vous n'êtes pas à l'origine de ce changement, contactez la scolarité.", "compte", null);
  }
}
