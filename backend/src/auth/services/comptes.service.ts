import { DUREE_CODE_ACTIVATION_MS, OtpService } from "./otp.service.js";
import { Injectable, Logger } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { DataSource, Repository } from "typeorm";
import { randomInt } from "node:crypto";
import { EnseignantEntity } from "../../identity/entities/enseignant.entity.js";
import { EtudiantEntity } from "../../identity/entities/etudiant.entity.js";
import { UtilisateurEntity } from "../../identity/entities/utilisateur.entity.js";
import { SequenceService } from "../../common/services/sequence.service.js";
import { SmsGatewayService } from "./sms/sms-gateway.service.js";
import { SessionService } from "./session.service.js";
import { erreurFormatTelephone, hacherMotDePasse, normaliserTelephone } from "../securite.js";
import { genererId } from "../../common/util/id-generator.js";
import { AnneeAcademiqueEntity } from "../../planification/entities/annee-academique.entity.js";
import { DepartementEntity } from "../../planification/entities/departement.entity.js";
import { periodeCourante } from "../../planification/regles.js";
import { aujourdhui } from "../../common/util/dates.js";
import { etudiantsExpires } from "../expiration-compte.js";
import { ConflitException, IntrouvableException, InvalideException } from "../../common/exceptions/domain-exception.js";

/** `"{3 chiffres}Ci{3 chiffres}ra"` - format fixe garantissant `erreurRobustesse` (lettres + chiffres), pas
 * besoin de le revalider. Porte le format de `lib/server/modules/comptes.ts`. */
export function genererMotDePasseTemporaire(): string {
  const a = String(randomInt(0, 1000)).padStart(3, "0");
  const b = String(randomInt(0, 1000)).padStart(3, "0");
  return `${a}Ci${b}ra`;
}

export type CompteEtudiantVue = {
  id: string;
  nom: string;
  prenom: string;
  matricule: string;
  identifiant: string;
  statutCompte: string;
  dernierAcces: string | null;
  /** L'identifiant technique de l'appareil ne sort pas du serveur : la page n'a besoin que de savoir s'il y en a un. */
  appareilAssocie: boolean;
  appareilDecrit: string | null;
  activeLe: string | null;
  telephoneRenseigne: boolean;
  /** RG-COMPTE-EXP : année d'inscription terminée sans réinscription. */
  expire: boolean;
};

function versVue(e: EtudiantEntity, expire = false): CompteEtudiantVue {
  return {
    id: e.id,
    nom: e.nom,
    prenom: e.prenom,
    matricule: e.matricule,
    identifiant: e.identifiant,
    statutCompte: e.statutCompte,
    dernierAcces: e.dernierAcces ? e.dernierAcces.toISOString() : null,
    appareilAssocie: e.identifiantAppareil !== null,
    appareilDecrit: e.appareilDecrit,
    activeLe: e.activeLe ? e.activeLe.toISOString() : null,
    telephoneRenseigne: e.contact !== null,
    expire,
  };
}

export type CompteEnseignantVue = {
  id: string;
  nom: string;
  prenom: string;
  matricule: string;
  identifiant: string;
  contact: string;
  specialite: string;
  roleAdministratif: string | null;
  departementId: string | null;
  statutCompte: string;
  identifiantAppareil: string | null;
};

function versVueEnseignant(e: EnseignantEntity): CompteEnseignantVue {
  return {
    id: e.id,
    nom: e.nom,
    prenom: e.prenom,
    matricule: e.matricule,
    identifiant: e.identifiant,
    contact: e.contact ?? "", // toujours renseigné pour un enseignant (obligatoire à la création,)
    specialite: e.specialite,
    roleAdministratif: e.roleAdministratif,
    departementId: e.departementId ?? null,
    statutCompte: e.statutCompte,
    identifiantAppareil: e.identifiantAppareil,
  };
}

export type ModifierEnseignantDonnees = { nom?: string; prenom?: string; contact?: string; specialite?: string; roleAdministratif?: string | null; departementId?: string | null };

@Injectable()
export class ComptesService {
  private readonly logger = new Logger(ComptesService.name);

  constructor(
    @InjectRepository(EnseignantEntity) private readonly enseignants: Repository<EnseignantEntity>,
    @InjectRepository(EtudiantEntity) private readonly etudiants: Repository<EtudiantEntity>,
    @InjectRepository(UtilisateurEntity) private readonly utilisateurs: Repository<UtilisateurEntity>,
    private readonly dataSource: DataSource,
    private readonly sequences: SequenceService,
    private readonly sessions: SessionService,
    private readonly sms: SmsGatewayService,
    private readonly otp: OtpService,
  ) {}

  /**
   * Adoption de l'application, par classe, pour l'année en cours (inscriptions actives ou redoublants) : combien
   * d'étudiants ont activé leur compte, lié leur téléphone (premier scan) et reçoivent les notifications push.
   * Indicateur de mise en service pour la Scolarité, inspiré des plateformes de vie scolaire ; rien de nominatif.
   */
  async adoption(): Promise<{ classeId: string; classe: string; inscrits: number; actives: number; telephones: number; notifications: number }[]> {
    const annees = await this.dataSource.getRepository(AnneeAcademiqueEntity).find();
    const anneeId = periodeCourante(annees, aujourdhui())?.id;
    if (!anneeId) return [];
    const lignes = await this.dataSource.query(
      `SELECT c."id" AS "classeId", c."nom" AS "classe",
              count(DISTINCT u."id")::int AS "inscrits",
              count(DISTINCT u."id") FILTER (WHERE u."statutCompte" = 'actif')::int AS "actives",
              count(DISTINCT u."id") FILTER (WHERE u."identifiantAppareil" IS NOT NULL)::int AS "telephones",
              count(DISTINCT j."utilisateurId")::int AS "notifications"
         FROM "inscriptions" i
         JOIN "utilisateurs" u ON u."id" = i."etudiantId"
         JOIN "classes" c ON c."id" = i."classeId"
         LEFT JOIN "jetons_push" j ON j."utilisateurId" = u."id"
        WHERE i."anneeId" = $1 AND i."statut" IN ('actif', 'redoublant')
        GROUP BY c."id", c."nom"
        ORDER BY c."nom"`,
      [anneeId],
    );
    return lignes as { classeId: string; classe: string; inscrits: number; actives: number; telephones: number; notifications: number }[];
  }

  /**
   *. Le matricule (`ENS-{n}`, compteur global) sert aussi d'identifiant de connexion. Le mot de passe
   * temporaire est envoyé par SMS ; si l'envoi échoue réellement (passerelle configurée mais en échec), toute
   * la création est annulée - comportement volontairement identique à l'original plutôt qu'une « fausse saga ».
   */
  async creerEnseignant(donnees: { nom: string; prenom: string; contact: string; specialite: string; roleAdministratif?: string; departementId?: string | null }): Promise<{ matricule: string }> {
    // Même règle que pour un étudiant : numéro valide, normalisé (chiffres et « + »), et propre à un seul compte -
    // c'est aussi ce qui empêche de créer deux fois le même enseignant.
    const contact = normaliserTelephone(donnees.contact);
    const erreurNumero = erreurFormatTelephone(contact);
    if (erreurNumero) throw new InvalideException(erreurNumero);
    donnees = { ...donnees, contact };
    if (donnees.departementId) await this.exigerDepartement(donnees.departementId);
    const motDePasseTemporaire = genererMotDePasseTemporaire();

    const matricule = await this.dataSource.transaction(async (manager) => {
      if (await manager.getRepository(UtilisateurEntity).exists({ where: { contact } })) {
        throw new ConflitException("Ce numéro de téléphone est déjà associé à un compte.");
      }
      const n = await this.sequences.prochaineValeur(manager, "enseignant_matricule");
      const matricule = `ENS-${String(n).padStart(4, "0")}`;
      const enseignant = manager.create(EnseignantEntity, {
        id: genererId("usr"),
        identifiant: matricule,
        matricule,
        nom: donnees.nom,
        prenom: donnees.prenom,
        contact: donnees.contact,
        specialite: donnees.specialite,
        roleAdministratif: donnees.roleAdministratif ?? null,
        departementId: donnees.departementId || null,
        motDePasseHash: await hacherMotDePasse(motDePasseTemporaire),
        motDePasseAChanger: true,
        statutCompte: "actif",
      });
      await manager.save(enseignant);
      return matricule;
    });

    try {
      await this.sms.envoyer(donnees.contact, `Eduka : votre identifiant est ${matricule}, mot de passe temporaire ${motDePasseTemporaire}.`, "mot_de_passe_temporaire", null);
    } catch (erreur) {
      // Compensation : le mot de passe temporaire n'a été transmis nulle part ailleurs, le compte est inutilisable tel quel.
      await this.enseignants.delete({ identifiant: matricule });
      this.logger.warn(`Création de l'enseignant ${matricule} annulée : SMS non envoyé.`);
      throw erreur;
    }

    return { matricule };
  }

  /**
   * `nom`/`prenom` sont chiffrés au repos (non déterministe, voir `UtilisateurEntity`) : ni recherche ILIKE ni
   * tri SQL ne sont possibles sur ces colonnes. Le tri se fait donc toujours en mémoire après déchiffrement
   * transparent, et la recherche textuelle combine un filtre SQL sur les colonnes en clair (`matricule`,
   * `identifiant`) avec un filtre en mémoire sur `nom`/`prenom` une fois les lignes chargées.
   */
  async listerComptesEtudiants(recherche?: string): Promise<CompteEtudiantVue[]> {
    const [etudiants, expires] = await Promise.all([this.etudiants.find(), etudiantsExpires(this.dataSource.manager, aujourdhui())]);
    const filtres = !recherche
      ? etudiants
      : etudiants.filter((e) => {
          const m = recherche.toLowerCase();
          return e.nom.toLowerCase().includes(m) || e.prenom.toLowerCase().includes(m) || e.matricule.toLowerCase().includes(m) || e.identifiant.toLowerCase().includes(m);
        });
    return filtres.sort((a, b) => a.nom.localeCompare(b.nom)).map((e) => versVue(e, expires.has(e.id)));
  }

  private async trouverEtudiant(id: string): Promise<EtudiantEntity> {
    const etudiant = await this.etudiants.findOne({ where: { id } });
    if (!etudiant) throw new IntrouvableException("Étudiant introuvable.");
    return etudiant;
  }

  async suspendre(id: string): Promise<void> {
    const etudiant = await this.trouverEtudiant(id);
    if (etudiant.statutCompte === "suspendu") return;
    etudiant.statutCompte = "suspendu";
    await this.etudiants.save(etudiant);
    await this.sessions.supprimerToutesDe(etudiant.id);
  }

  async reactiver(id: string): Promise<void> {
    const etudiant = await this.trouverEtudiant(id);
    if (etudiant.statutCompte !== "suspendu") throw new ConflitException("Seul un compte suspendu peut être réactivé.");
    etudiant.statutCompte = "actif";
    await this.etudiants.save(etudiant);
  }

  /**
   * L'activation se fait sans la Scolarité. Si un étudiant signale que son compte a été activé par
   * quelqu'un d'autre (matricule deviné), la Scolarité l'annule : mot de passe, appareil et sessions sont
   * effacés, et l'étudiant refait l'activation depuis son propre téléphone. Les présences restent intactes.
   */
  async annulerActivation(id: string): Promise<void> {
    const etudiant = await this.trouverEtudiant(id);
    if (etudiant.statutCompte !== "actif") throw new ConflitException("Seul un compte actif peut voir son activation annulée.");
    etudiant.statutCompte = "en_attente_activation";
    etudiant.motDePasseHash = null;
    etudiant.identifiantAppareil = null;
    etudiant.appareilDecrit = null;
    etudiant.activeLe = null;
    await this.etudiants.save(etudiant);
    await this.sessions.supprimerToutesDe(etudiant.id);
  }

  /** Code d'activation à remettre à l'étudiant (dossier sans date de naissance, ou date oubliée). Un nouveau
   * code remplace le précédent : seul le plus récent est accepté. */
  async codeActivation(id: string): Promise<{ code: string; expireA: string }> {
    const etudiant = await this.trouverEtudiant(id);
    if (etudiant.statutCompte !== "en_attente_activation") throw new ConflitException("Ce compte est déjà activé.");
    const code = await this.otp.creer(etudiant.id, "activation", null, DUREE_CODE_ACTIVATION_MS);
    return { code, expireA: new Date(Date.now() + DUREE_CODE_ACTIVATION_MS).toISOString() };
  }

  async reinitialiserAppareil(id: string): Promise<void> {
    const etudiant = await this.trouverEtudiant(id);
    etudiant.identifiantAppareil = null;
    await this.etudiants.save(etudiant);
  }

  /** Même remarque que `listerComptesEtudiants` : `nom`/`prenom` chiffrés non déterministes, filtre en mémoire. */
  async listerComptesEnseignants(recherche?: string): Promise<CompteEnseignantVue[]> {
    const enseignants = await this.enseignants.find();
    const filtres = !recherche
      ? enseignants
      : enseignants.filter((e) => {
          const m = recherche.toLowerCase();
          return (
            e.nom.toLowerCase().includes(m) ||
            e.prenom.toLowerCase().includes(m) ||
            e.matricule.toLowerCase().includes(m) ||
            e.identifiant.toLowerCase().includes(m) ||
            e.specialite.toLowerCase().includes(m)
          );
        });
    return filtres.sort((a, b) => a.nom.localeCompare(b.nom)).map(versVueEnseignant);
  }

  async compteEnseignant(id: string): Promise<CompteEnseignantVue> {
    return versVueEnseignant(await this.trouverEnseignant(id));
  }

  private async trouverEnseignant(id: string): Promise<EnseignantEntity> {
    const enseignant = await this.enseignants.findOne({ where: { id } });
    if (!enseignant) throw new IntrouvableException("Enseignant introuvable.");
    return enseignant;
  }

  /** Correction d'un compte enseignant après sa création. Le contact, s'il change, doit rester unique tous types de compte confondus
   * (même règle que `AuthService.telephone` pour le changement de numéro en libre-service). */
  async modifierEnseignant(id: string, donnees: ModifierEnseignantDonnees): Promise<CompteEnseignantVue> {
    const enseignant = await this.trouverEnseignant(id);
    if (donnees.contact !== undefined) {
      const erreur = erreurFormatTelephone(donnees.contact);
      if (erreur) throw new InvalideException(erreur);
      const contactNormalise = normaliserTelephone(donnees.contact);
      const existant = await this.utilisateurs.findOne({ where: { contact: contactNormalise } });
      if (existant && existant.id !== enseignant.id) throw new ConflitException("Ce numéro est déjà utilisé par un autre compte.");
      // Toujours la forme normalisée : c'est elle que protège l'index unique (« +242 06… » et « +24206… » sont un même numéro).
      enseignant.contact = contactNormalise;
    }
    if (donnees.nom !== undefined) enseignant.nom = donnees.nom;
    if (donnees.prenom !== undefined) enseignant.prenom = donnees.prenom;
    if (donnees.specialite !== undefined) enseignant.specialite = donnees.specialite;
    if (donnees.roleAdministratif !== undefined) enseignant.roleAdministratif = donnees.roleAdministratif;
    const nouveauDepartement = donnees.departementId === undefined ? undefined : donnees.departementId || null;
    if (nouveauDepartement !== undefined && nouveauDepartement !== enseignant.departementId) {
      if (nouveauDepartement) await this.exigerDepartement(nouveauDepartement);
      await this.dataSource.transaction(async (manager) => {
        // Un chef qui quitte son département n'en est plus le chef.
        await manager.getRepository(DepartementEntity).update({ chefId: enseignant.id }, { chefId: null });
        enseignant.departementId = nouveauDepartement;
        await manager.getRepository(EnseignantEntity).save(enseignant);
      });
    } else {
      await this.enseignants.save(enseignant);
    }
    // Un rôle donné ou retiré prend effet à la requête suivante, sans reconnexion.
    this.sessions.oublier(enseignant.id);
    return versVueEnseignant(enseignant);
  }

  private async exigerDepartement(id: string): Promise<void> {
    if (!(await this.dataSource.getRepository(DepartementEntity).exists({ where: { id } }))) throw new IntrouvableException("Département introuvable.");
  }

  async suspendreEnseignant(id: string): Promise<void> {
    const enseignant = await this.trouverEnseignant(id);
    if (enseignant.statutCompte === "suspendu") return;
    enseignant.statutCompte = "suspendu";
    await this.enseignants.save(enseignant);
    await this.sessions.supprimerToutesDe(enseignant.id);
  }

  async reactiverEnseignant(id: string): Promise<void> {
    const enseignant = await this.trouverEnseignant(id);
    if (enseignant.statutCompte !== "suspendu") throw new ConflitException("Seul un compte suspendu peut être réactivé.");
    enseignant.statutCompte = "actif";
    await this.enseignants.save(enseignant);
  }

  async reinitialiserAppareilEnseignant(id: string): Promise<void> {
    const enseignant = await this.trouverEnseignant(id);
    enseignant.identifiantAppareil = null;
    await this.enseignants.save(enseignant);
  }
}
