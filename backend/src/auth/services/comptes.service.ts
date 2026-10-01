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
import { hacherMotDePasse, erreurFormatTelephone, normaliserTelephone } from "../securite.js";
import { genererId } from "../../common/util/id-generator.js";
import { ConflitException, IntrouvableException, InvalideException } from "../../common/exceptions/domain-exception.js";

/** `"{3 chiffres}Ci{3 chiffres}ra"` — format fixe garantissant `erreurRobustesse` (lettres + chiffres), pas
 * besoin de le revalider. Porte le format de `lib/server/modules/comptes.ts` (CU21). */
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
  identifiantAppareil: string | null;
};

function versVue(e: EtudiantEntity): CompteEtudiantVue {
  return { id: e.id, nom: e.nom, prenom: e.prenom, matricule: e.matricule, identifiant: e.identifiant, statutCompte: e.statutCompte, identifiantAppareil: e.identifiantAppareil };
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
    contact: e.contact,
    specialite: e.specialite,
    roleAdministratif: e.roleAdministratif,
    statutCompte: e.statutCompte,
    identifiantAppareil: e.identifiantAppareil,
  };
}

export type ModifierEnseignantDonnees = { nom?: string; prenom?: string; contact?: string; specialite?: string; roleAdministratif?: string | null };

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
  ) {}

  /**
   * CU21. Le matricule (`ENS-{n}`, compteur global) sert aussi d'identifiant de connexion. Le mot de passe
   * temporaire est envoyé par SMS ; si l'envoi échoue réellement (passerelle configurée mais en échec), toute
   * la création est annulée — comportement volontairement identique à l'original plutôt qu'une « fausse saga ».
   */
  async creerEnseignant(donnees: { nom: string; prenom: string; contact: string; specialite: string; roleAdministratif?: string }): Promise<{ matricule: string }> {
    const motDePasseTemporaire = genererMotDePasseTemporaire();

    const matricule = await this.dataSource.transaction(async (manager) => {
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
        motDePasseHash: await hacherMotDePasse(motDePasseTemporaire),
        motDePasseAChanger: true,
        statutCompte: "actif",
      });
      await manager.save(enseignant);
      return matricule;
    });

    try {
      await this.sms.envoyer(donnees.contact, `CIRAS : votre identifiant est ${matricule}, mot de passe temporaire ${motDePasseTemporaire}.`, "mot_de_passe_temporaire", null);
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
    const etudiants = await this.etudiants.find();
    const filtres = !recherche
      ? etudiants
      : etudiants.filter((e) => {
          const m = recherche.toLowerCase();
          return e.nom.toLowerCase().includes(m) || e.prenom.toLowerCase().includes(m) || e.matricule.toLowerCase().includes(m) || e.identifiant.toLowerCase().includes(m);
        });
    return filtres.sort((a, b) => a.nom.localeCompare(b.nom)).map(versVue);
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

  /** CU21 (correction post-création). Le contact, s'il change, doit rester unique tous types de compte confondus
   * (même règle que `AuthService.telephone` pour le changement de numéro en libre-service). */
  async modifierEnseignant(id: string, donnees: ModifierEnseignantDonnees): Promise<CompteEnseignantVue> {
    const enseignant = await this.trouverEnseignant(id);
    if (donnees.contact !== undefined) {
      const erreur = erreurFormatTelephone(donnees.contact);
      if (erreur) throw new InvalideException(erreur);
      const contactNormalise = normaliserTelephone(donnees.contact);
      const existant = await this.utilisateurs.findOne({ where: { contact: contactNormalise } });
      if (existant && existant.id !== enseignant.id) throw new InvalideException("Ce numéro est déjà utilisé par un autre compte.");
      enseignant.contact = donnees.contact;
    }
    if (donnees.nom !== undefined) enseignant.nom = donnees.nom;
    if (donnees.prenom !== undefined) enseignant.prenom = donnees.prenom;
    if (donnees.specialite !== undefined) enseignant.specialite = donnees.specialite;
    if (donnees.roleAdministratif !== undefined) enseignant.roleAdministratif = donnees.roleAdministratif;
    await this.enseignants.save(enseignant);
    return versVueEnseignant(enseignant);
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
