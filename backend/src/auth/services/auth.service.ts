import { Injectable } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { ILike, Repository } from "typeorm";
import { UtilisateurEntity } from "../../identity/entities/utilisateur.entity.js";
import { EtudiantEntity } from "../../identity/entities/etudiant.entity.js";
import { PersonnelAdministratifEntity } from "../../identity/entities/personnel-administratif.entity.js";
import { profilDe, type ProfilSession } from "../../identity/profil.js";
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
import { CompteNonActiveException, CompteSuspenduException, ClientNonAutoriseException, CodeInvalideException, IdentifiantsIncorrectsException } from "../exceptions.js";
import { InvalideException } from "../../common/exceptions/domain-exception.js";

export type ResultatConnexion = { profil: ProfilSession; roles: Role[]; jeton: string; client: ClientSession };

@Injectable()
export class AuthService {
  constructor(
    @InjectRepository(UtilisateurEntity) private readonly utilisateurs: Repository<UtilisateurEntity>,
    @InjectRepository(EtudiantEntity) private readonly etudiants: Repository<EtudiantEntity>,
    private readonly sessions: SessionService,
    private readonly otp: OtpService,
    private readonly sms: SmsGatewayService,
  ) {}

  async connexion(identifiant: string, motDePasse: string, client: ClientSession): Promise<ResultatConnexion> {
    const utilisateur = await this.utilisateurs.findOne({ where: { identifiant: ILike(identifiant) } });
    if (!utilisateur) throw new IdentifiantsIncorrectsException();
    if (utilisateur.statutCompte === "en_attente_activation") throw new CompteNonActiveException();
    if (!utilisateur.motDePasseHash || !(await verifierMotDePasse(motDePasse, utilisateur.motDePasseHash))) {
      throw new IdentifiantsIncorrectsException();
    }
    if (utilisateur.statutCompte === "suspendu") throw new CompteSuspenduException();
    if (client === "mobile" && utilisateur instanceof PersonnelAdministratifEntity) throw new ClientNonAutoriseException();

    const { jeton } = await this.sessions.creer(utilisateur.id, client);
    utilisateur.dernierAcces = new Date();
    await this.utilisateurs.save(utilisateur);

    return { profil: profilDe(utilisateur), roles: deriverRoles(utilisateur), jeton, client };
  }

  async deconnexion(jeton: string | null): Promise<void> {
    if (jeton) await this.sessions.supprimerParJeton(jeton);
  }

  moi(utilisateur: UtilisateurEntity, roles: Role[]): { profil: ProfilSession; roles: Role[] } {
    return { profil: profilDe(utilisateur), roles };
  }

  /** CU24 : le compte doit être `en_attente_activation`, le téléphone doit correspondre à celui du dossier. */
  async activation(matricule: string, contact: string, motDePasse: string, identifiantAppareil: string): Promise<ResultatConnexion> {
    const utilisateur = await this.etudiants.findOne({ where: { matricule, statutCompte: "en_attente_activation" } });
    if (!utilisateur || normaliserTelephone(utilisateur.contact) !== normaliserTelephone(contact)) {
      throw new InvalideException("Matricule ou numéro de téléphone incorrect.");
    }

    const erreur = erreurRobustesse(motDePasse);
    if (erreur) throw new InvalideException(erreur);

    utilisateur.motDePasseHash = await hacherMotDePasse(motDePasse);
    utilisateur.statutCompte = "actif";
    utilisateur.identifiantAppareil = identifiantAppareil;
    utilisateur.motDePasseAChanger = false;
    await this.utilisateurs.save(utilisateur);

    const { jeton } = await this.sessions.creer(utilisateur.id, "mobile");
    return { profil: profilDe(utilisateur), roles: deriverRoles(utilisateur), jeton, client: "mobile" };
  }

  /** CU25 : invalide TOUTES les sessions de l'utilisateur, y compris celle qui vient de faire l'appel. */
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
   * CU26, étape 1 : toujours le même message générique (pas d'énumération de compte), sauf pour le cas
   * `en_attente_activation` qui redirige explicitement vers l'activation mobile — comportement identique à
   * l'original, assumé tel quel dans le plan de migration.
   */
  async motDePasseOublie(identifiant: string, contact: string): Promise<void> {
    const utilisateur = await this.utilisateurs.findOne({ where: { identifiant: ILike(identifiant) } });
    if (!utilisateur || normaliserTelephone(utilisateur.contact) !== normaliserTelephone(contact)) return;
    if (utilisateur.statutCompte === "en_attente_activation") {
      throw new InvalideException("Ce compte n'est pas encore activé : utilisez l'activation depuis l'application mobile.");
    }
    if (utilisateur.statutCompte !== "actif") return;

    const code = await this.otp.creer(utilisateur.id, "reinitialisation");
    await this.sms.envoyer(utilisateur.contact, `CIRAS : votre code de réinitialisation est ${code} (valable 10 minutes).`, "code_verification", null);
  }

  async motDePasseOublieConfirmation(identifiant: string, code: string, nouveau: string): Promise<void> {
    const utilisateur = await this.utilisateurs.findOne({ where: { identifiant: ILike(identifiant) } });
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

  /** CU34, étape 1 : envoie un code au NOUVEAU numéro (pas à l'ancien) pour prouver qu'il est joignable. */
  async telephone(utilisateur: UtilisateurEntity, nouveauContact: string): Promise<void> {
    const erreur = erreurFormatTelephone(nouveauContact);
    if (erreur) throw new InvalideException(erreur);

    const existant = await this.utilisateurs.findOne({ where: { contact: normaliserTelephone(nouveauContact) } });
    if (existant && existant.id !== utilisateur.id) throw new InvalideException("Ce numéro est déjà utilisé par un autre compte.");

    const code = await this.otp.creer(utilisateur.id, "telephone", normaliserTelephone(nouveauContact));
    await this.sms.envoyer(nouveauContact, `CIRAS : votre code de confirmation est ${code} (valable 10 minutes).`, "code_verification", null);
  }

  /** CU34, étape 2 : sécurise en avertissant l'ANCIEN numéro que le compte vient de changer de téléphone. */
  async telephoneConfirmation(utilisateur: UtilisateurEntity, code: string): Promise<void> {
    const ligne = await this.otp.consommer(utilisateur.id, "telephone", code);
    if (!ligne || !ligne.nouveauContact) throw new CodeInvalideException();

    const ancienContact = utilisateur.contact;
    utilisateur.contact = ligne.nouveauContact;
    await this.utilisateurs.save(utilisateur);
    await this.sms.envoyer(ancienContact, "CIRAS : le numéro de téléphone de votre compte vient d'être modifié. Si vous n'êtes pas à l'origine de ce changement, contactez la scolarité.", "compte", null);
  }
}
