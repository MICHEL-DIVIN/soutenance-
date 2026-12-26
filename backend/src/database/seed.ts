import "dotenv/config";
import "../config/fuseau.js";
import { DataSource } from "typeorm";
import { sslPourUrl } from "./ssl.js";
import { genererId } from "../common/util/id-generator.js";
import { hacherMotDePasse } from "../auth/securite.js";
import { UtilisateurEntity } from "../identity/entities/utilisateur.entity.js";
import { EnseignantEntity } from "../identity/entities/enseignant.entity.js";
import { EtudiantEntity } from "../identity/entities/etudiant.entity.js";
import { PersonnelAdministratifEntity } from "../identity/entities/personnel-administratif.entity.js";
import { AdministrateurEntity } from "../identity/entities/administrateur.entity.js";
import { ParentEntity } from "../identity/entities/parent.entity.js";
import { SessionEntity } from "../auth/entities/session.entity.js";
import { CodeVerificationEntity } from "../auth/entities/code-verification.entity.js";
import { EnvoiSmsEntity } from "../auth/entities/envoi-sms.entity.js";
import { SequenceEntity } from "../common/entities/sequence.entity.js";
import { CycleEntity } from "../planification/entities/cycle.entity.js";
import { FiliereEntity } from "../planification/entities/filiere.entity.js";
import { ParcoursEntity } from "../planification/entities/parcours.entity.js";
import { ClasseAnneeEntity } from "../planification/entities/classe-annee.entity.js";
import { UeAnneeEntity } from "../planification/entities/ue-annee.entity.js";
import { NiveauEntity } from "../planification/entities/niveau.entity.js";
import { ClasseEntity } from "../planification/entities/classe.entity.js";
import { UeEntity } from "../planification/entities/ue.entity.js";
import { UniteEnseignementEntity } from "../planification/entities/unite-enseignement.entity.js";
import { ContenuNotionnelEntity } from "../planification/entities/contenu-notionnel.entity.js";
import { SalleEntity } from "../planification/entities/salle.entity.js";
import { AnneeAcademiqueEntity } from "../planification/entities/annee-academique.entity.js";
import { SemestreEntity } from "../planification/entities/semestre.entity.js";
import { SemestreAnneeEntity } from "../planification/entities/semestre-annee.entity.js";
import { EmploiDuTempsEntity } from "../planification/entities/emploi-du-temps.entity.js";
import { SeanceEntity } from "../planification/entities/seance.entity.js";
import { InscriptionEntity } from "../dossier/entities/inscription.entity.js";
import { BureauDeClasseEntity } from "../dossier/entities/bureau-de-classe.entity.js";
import { PresenceEntity } from "../pointage/entities/presence.entity.js";
import { PieceJustificatifEntity } from "../pointage/entities/piece-justificatif.entity.js";
import { FicheDeCoursEntity } from "../suivi/entities/fiche-de-cours.entity.js";

/**
 * Jeu de démonstration minimal et IDEMPOTENT (rejouable sans dupliquer) - un compte par rôle, mot de passe
 * unique en clair affiché à la fin (jamais consigné ailleurs). Sert à la vérification manuelle de la Phase 6
 * (bascule web/mobile) : contrairement aux tests e2e, qui créent puis suppriment leurs propres comptes, ces
 * comptes-ci restent en base pour qu'un humain (ou un script de fumée) puisse s'y connecter.
 *
 * Structure minimale : les deux cycles (Licence, Master), créés s'ils manquent. Les niveaux (L1 à M2) forment un
 * catalogue fixe, créé par les migrations, jamais par un seed ; les semestres se créent dans la structure académique.
 *
 * Usage : npm run seed   (lit backend/.env - DIRECT_URL, jamais DATABASE_URL, pour les mêmes raisons que les
 * migrations : le pooler en mode transaction ne convient pas à une session de plusieurs requêtes liées).
 */
const MOT_DE_PASSE_DEMO = "Demo2026!";

const dataSource = new DataSource({
  type: "postgres",
  url: process.env.DIRECT_URL,
  ssl: sslPourUrl(process.env.DIRECT_URL as string),
  synchronize: false,
  entities: [
    UtilisateurEntity,
    EnseignantEntity,
    EtudiantEntity,
    PersonnelAdministratifEntity,
    AdministrateurEntity,
    ParentEntity,
    SessionEntity,
    CodeVerificationEntity,
    EnvoiSmsEntity,
    SequenceEntity,
    CycleEntity,
    FiliereEntity,
    ParcoursEntity,
    ClasseAnneeEntity,
    UeAnneeEntity,
    NiveauEntity,
    ClasseEntity,
    UeEntity,
    UniteEnseignementEntity,
    ContenuNotionnelEntity,
    SalleEntity,
    AnneeAcademiqueEntity,
    SemestreEntity,
    SemestreAnneeEntity,
    EmploiDuTempsEntity,
    SeanceEntity,
    InscriptionEntity,
    BureauDeClasseEntity,
    PresenceEntity,
    PieceJustificatifEntity,
    FicheDeCoursEntity,
  ],
});

async function creerSiAbsent<T extends { identifiant: string }>(repo: import("typeorm").Repository<T & { id: string }>, identifiant: string, construire: () => Promise<Partial<T>>): Promise<void> {
  const existant = await repo.findOne({ where: { identifiant } as never });
  if (existant) {
    console.log(`↷ ${identifiant} existe déjà, inchangé.`);
    return;
  }
  await repo.save(repo.create((await construire()) as never));
  console.log(`✓ ${identifiant} créé.`);
}

async function main() {
  await dataSource.initialize();
  const motDePasseHash = await hacherMotDePasse(MOT_DE_PASSE_DEMO);

  // ---- Structure minimale : les deux cycles du LMD (niveaux : catalogue de la migration). ----
  const cycles = dataSource.getRepository(CycleEntity);
  for (const [nom, code, nbAnnees] of [["Licence", "LIC", 3], ["Master", "MAS", 2]] as const) {
    if (await cycles.findOne({ where: [{ nom }, { code }] })) {
      console.log(`↷ cycle ${nom} existe déjà, inchangé.`);
    } else {
      await cycles.insert({ id: genererId("cyc"), nom, code, nbAnnees, commentaire: null, actif: true });
      console.log(`✓ cycle ${nom} créé.`);
    }
  }

  await creerSiAbsent(dataSource.getRepository(AdministrateurEntity), "ADMIN", async (): Promise<Partial<AdministrateurEntity>> => ({
    id: genererId("usr"),
    identifiant: "ADMIN",
    nom: "Administrateur",
    prenom: "CIRAS",
    contact: "+242060000100",
    statutCompte: "actif",
    motDePasseHash,
  }));

  await creerSiAbsent(dataSource.getRepository(PersonnelAdministratifEntity), "DAP-DC-01-26", async (): Promise<Partial<PersonnelAdministratifEntity>> => ({
    id: genererId("usr"),
    identifiant: "DAP-DC-01-26",
    nom: "Direction",
    prenom: "CIRAS",
    contact: "+242060000101",
    fonction: "Direction",
    statutCompte: "actif",
    motDePasseHash,
  }));

  await creerSiAbsent(dataSource.getRepository(PersonnelAdministratifEntity), "DSE-SC-01-26", async (): Promise<Partial<PersonnelAdministratifEntity>> => ({
    id: genererId("usr"),
    identifiant: "DSE-SC-01-26",
    nom: "Scolarité",
    prenom: "CIRAS",
    contact: "+242060000102",
    fonction: "Gestionnaire de scolarité",
    statutCompte: "actif",
    motDePasseHash,
  }));

  // les deux comptes ci-dessus portent le numéro 01 de leur division : le prochain compte créé aura 02
  for (const cle of ["personnel_DAP", "personnel_DSE"]) {
    await dataSource.query(`INSERT INTO sequences (key, value) VALUES ($1, 1) ON CONFLICT (key) DO UPDATE SET value = GREATEST(sequences.value, 1)`, [cle]);
  }

  await creerSiAbsent(dataSource.getRepository(EnseignantEntity), "ENS-0001", async (): Promise<Partial<EnseignantEntity>> => ({
    id: genererId("usr"),
    identifiant: "ENS-0001",
    matricule: "ENS-0001",
    nom: "Nzila",
    prenom: "Enseignant",
    contact: "+242060000103",
    specialite: "Informatique",
    statutCompte: "actif",
    motDePasseHash,
  }));

  // ENS-0001 est créé directement ci-dessus, en dehors du compteur atomique de SequenceService - sans cette
  // synchronisation, POST /enseignants générerait à nouveau "ENS-0001" et percuterait la contrainte d'unicité
  // sur `identifiant` (trouvé en testant via postman/run.mjs : 500 non géré, pas une simple 409 propre).
  await dataSource.query(`INSERT INTO sequences (key, value) VALUES ('enseignant_matricule', 1) ON CONFLICT (key) DO NOTHING`);

  await creerSiAbsent(dataSource.getRepository(EtudiantEntity), "CIRAS-0001", async (): Promise<Partial<EtudiantEntity>> => ({
    id: genererId("usr"),
    identifiant: "CIRAS-0001",
    matricule: "CIRAS-0001",
    nom: "Moukala",
    prenom: "Étudiant",
    contact: "+242060000104",
    dateNaissance: "2003-05-12",
    statutCompte: "actif",
    motDePasseHash,
  }));

  await dataSource.destroy();
  console.log(`\nMot de passe pour tous les comptes de démonstration : ${MOT_DE_PASSE_DEMO}`);
}

await main();
