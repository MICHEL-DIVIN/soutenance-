import "dotenv/config";
import "../config/fuseau.js";
import { DataSource } from "typeorm";
import { sslPourUrl } from "./ssl.js";
import { genererId } from "../common/util/id-generator.js";
import { ajouterJours } from "../common/util/dates.js";
import { datesDesSeances } from "../planification/regles.js";
import { hacherMotDePasse } from "../auth/securite.js";
import { empreinteSignature, type SignatureManuscrite } from "../suivi/signature.js";
import { UtilisateurEntity } from "../identity/entities/utilisateur.entity.js";
import { EnseignantEntity } from "../identity/entities/enseignant.entity.js";
import { EtudiantEntity } from "../identity/entities/etudiant.entity.js";
import { PersonnelAdministratifEntity } from "../identity/entities/personnel-administratif.entity.js";
import { ParentEntity } from "../identity/entities/parent.entity.js";
import { SequenceEntity } from "../common/entities/sequence.entity.js";
import { DepartementEntity } from "../planification/entities/departement.entity.js";
import { ClasseEntity } from "../planification/entities/classe.entity.js";
import { UeEntity } from "../planification/entities/ue.entity.js";
import { ChapitreEntity } from "../planification/entities/chapitre.entity.js";
import { SalleEntity } from "../planification/entities/salle.entity.js";
import { AnneeAcademiqueEntity } from "../planification/entities/annee-academique.entity.js";
import { SemestreEntity } from "../planification/entities/semestre.entity.js";
import { EmploiDuTempsEntity } from "../planification/entities/emploi-du-temps.entity.js";
import { SeanceEntity } from "../planification/entities/seance.entity.js";
import { cycleDuNiveau, type Jour } from "../planification/entities/enums.js";
import { InscriptionEntity } from "../dossier/entities/inscription.entity.js";
import { BureauDeClasseEntity } from "../dossier/entities/bureau-de-classe.entity.js";
import { PresenceEntity } from "../pointage/entities/presence.entity.js";
import { PieceJustificatifEntity } from "../pointage/entities/piece-justificatif.entity.js";
import { FicheDeCoursEntity } from "../suivi/entities/fiche-de-cours.entity.js";
import { formaterMatricule, prefixeMatricule } from "../dossier/matricule.js";

/**
 * Jeu de démonstration RICHE (structure académique, étudiants, emploi du temps, historique de séances,
 * présences, fiches de cours) - porté depuis `lib/server/seed.ts` (ancien backend Next.js/JSON) vers Postgres.
 * IDEMPOTENT au niveau global uniquement (s'arrête si des classes existent déjà) : contrairement à `seed.ts`
 * (comptes de démo, rejouable), celui-ci ne doit être exécuté qu'une fois sur une base vide/quasi vide.
 *
 * Usage : npm run seed:demo   (lit backend/.env - DIRECT_URL, jamais DATABASE_URL, voir seed.ts).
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
    ParentEntity,
    SequenceEntity,
    DepartementEntity,
    ClasseEntity,
    UeEntity,
    ChapitreEntity,
    SalleEntity,
    AnneeAcademiqueEntity,
    SemestreEntity,
    EmploiDuTempsEntity,
    SeanceEntity,
    InscriptionEntity,
    BureauDeClasseEntity,
    PresenceEntity,
    PieceJustificatifEntity,
    FicheDeCoursEntity,
  ],
});

function generateur(graine: number) {
  let a = graine;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const hasard = generateur(20260923);
const pad = (n: number) => String(n).padStart(2, "0");
const dateISO = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const heureHM = (d: Date) => `${pad(d.getHours())}:${pad(d.getMinutes())}`;
function combinerDateHeure(date: string, heure: string): Date {
  const [a, m, j] = date.split("-").map(Number);
  const [h, min] = heure.split(":").map(Number);
  return new Date(a, m - 1, j, h, min, 0, 0);
}

type DefChapitre = [titre: string, objectif: string, sous?: [string, string][]];
const PROGRAMMES: Record<string, DefChapitre[]> = {
  "GL-301": [
    ["Complexité des algorithmes", "Évaluer le coût d'un algorithme", [
      ["Notations asymptotiques", "Manipuler O, Ω et Θ"],
      ["Analyse amortie", "Justifier le coût moyen d'une suite d'opérations"],
    ]],
    ["Structures de données avancées", "Choisir la structure adaptée à un problème", [
      ["Tas et files de priorité", "Implémenter un tas binaire"],
      ["Arbres équilibrés", "Maintenir un AVL ou un arbre rouge-noir"],
    ]],
    ["Graphes", "Modéliser et parcourir un graphe", [
      ["Parcours en largeur et en profondeur", "Appliquer BFS et DFS"],
      ["Plus courts chemins", "Appliquer Dijkstra et Bellman-Ford"],
    ]],
    ["Programmation dynamique", "Résoudre un problème par sous-problèmes"],
  ],
  "GL-305": [
    ["Cycle de vie du logiciel", "Situer les modèles de développement"],
    ["Diagrammes de cas d'utilisation", "Recueillir et formaliser les besoins"],
    ["Diagrammes de classes", "Construire un modèle conceptuel"],
    ["Diagrammes de séquence", "Décrire les interactions d'un scénario"],
    ["Du modèle au code", "Traduire la conception en implémentation"],
  ],
  "GL-310": [
    ["Rappels du modèle relationnel", "Normaliser un schéma"],
    ["SQL avancé", "Écrire jointures, sous-requêtes et agrégats"],
    ["Transactions et concurrence", "Garantir les propriétés ACID"],
    ["Indexation et optimisation", "Lire un plan d'exécution"],
  ],
  "GL-320": [
    ["Programmation linéaire", "Formuler un programme linéaire"],
    ["Méthode du simplexe", "Résoudre un programme linéaire"],
    ["Problèmes de flots", "Calculer un flot maximal"],
  ],
  "GL-401": [
    ["Styles architecturaux", "Comparer monolithe, couches et microservices"],
    ["Patrons de conception", "Appliquer les patrons du GoF"],
    ["Architecture hexagonale", "Isoler le domaine de l'infrastructure"],
    ["Documentation d'architecture", "Rédiger des décisions d'architecture"],
  ],
  "GL-410": [
    ["Entrepôts de données", "Modéliser en étoile"],
    ["Traitements distribués", "Écrire un traitement MapReduce"],
    ["Qualité des données", "Détecter et corriger les anomalies"],
  ],
  "GL-420": [
    ["Conteneurisation", "Construire et exécuter des images"],
    ["Intégration continue", "Automatiser les tests et la construction"],
    ["Déploiement sur le cloud", "Déployer une application multi-services"],
  ],
  "GL-430": [
    ["Menaces applicatives", "Identifier les vulnérabilités du Top 10 OWASP"],
    ["Authentification et sessions", "Sécuriser l'accès à une application"],
  ],
  "RT-201": [
    ["Logique et ensembles", "Raisonner formellement"],
    ["Combinatoire", "Dénombrer des configurations"],
    ["Théorie des graphes", "Appliquer les graphes aux réseaux"],
  ],
  "RT-210": [
    ["Adressage IPv4 et IPv6", "Concevoir un plan d'adressage"],
    ["Routage statique et dynamique", "Configurer OSPF"],
    ["Commutation et VLAN", "Segmenter un réseau local"],
    ["Services réseau", "Déployer DHCP et DNS"],
  ],
  "RT-220": [
    ["Processus et ordonnancement", "Comparer les politiques d'ordonnancement"],
    ["Gestion de la mémoire", "Expliquer pagination et segmentation"],
    ["Systèmes de fichiers", "Administrer un système de fichiers"],
  ],
  // ---- 2e période (S4, S6, S8) ----
  "GL-330": [
    ["Architecture d'une application web", "Séparer client, API et données"],
    ["API REST", "Concevoir et documenter une API"],
    ["Authentification", "Protéger une API par jetons"],
  ],
  "GL-340": [
    ["Analyse lexicale", "Écrire un analyseur lexical"],
    ["Analyse syntaxique", "Construire un analyseur descendant"],
    ["Génération de code", "Produire un code intermédiaire"],
  ],
  "GL-350": [
    ["Modèles des systèmes répartis", "Décrire horloges et états globaux"],
    ["Communication par messages", "Mettre en œuvre une file de messages"],
    ["Tolérance aux pannes", "Répliquer un service"],
  ],
  "MA-360": [
    ["Probabilités discrètes", "Calculer une loi et son espérance"],
    ["Statistique descriptive", "Résumer une série de données"],
    ["Estimation", "Construire un intervalle de confiance"],
  ],
  "GL-440": [
    ["Méthodes agiles", "Conduire un projet en Scrum"],
    ["Estimation et planification", "Découper et chiffrer un produit"],
    ["Suivi d'un projet", "Piloter par les indicateurs"],
  ],
  "GL-450": [
    ["Apprentissage supervisé", "Entraîner et évaluer un modèle"],
    ["Réseaux de neurones", "Expliquer la rétropropagation"],
    ["Mise en production", "Déployer un modèle"],
  ],
  "RT-230": [
    ["Signaux et spectres", "Lire le spectre d'un signal"],
    ["Modulations", "Comparer les modulations numériques"],
    ["Supports de transmission", "Choisir un support adapté"],
  ],
  "RT-240": [
    ["Sockets", "Écrire un client et un serveur TCP"],
    ["Protocoles applicatifs", "Implémenter un protocole simple"],
    ["Supervision", "Surveiller un réseau"],
  ],
  "MA-250": [
    ["Suites et séries", "Étudier la convergence"],
    ["Analyse numérique", "Approcher une solution d'équation"],
    ["Algèbre linéaire", "Résoudre un système linéaire"],
  ],
};

async function main() {
  await dataSource.initialize();

  const classesExistantes = await dataSource.getRepository(ClasseEntity).count();
  if (classesExistantes > 0) {
    console.log(`Des classes existent déjà (${classesExistantes}) - seed-demo n'écrit rien pour éviter les doublons.`);
    await dataSource.destroy();
    return;
  }

  const maintenant = new Date();
  const aujourdhui = dateISO(maintenant);
  const anneeDebut = maintenant.getMonth() >= 8 ? maintenant.getFullYear() : maintenant.getFullYear() - 1;
  const motDePasseHash = await hacherMotDePasse(MOT_DE_PASSE_DEMO);

  const utilisateursRepo = dataSource.getRepository(UtilisateurEntity);
  const enseignantRepo = dataSource.getRepository(EnseignantEntity);
  const etudiantRepo = dataSource.getRepository(EtudiantEntity);
  const parentRepo = dataSource.getRepository(ParentEntity);
  const departementRepo = dataSource.getRepository(DepartementEntity);
  const classeRepo = dataSource.getRepository(ClasseEntity);
  const salleRepo = dataSource.getRepository(SalleEntity);
  const ueRepo = dataSource.getRepository(UeEntity);
  const chapitreRepo = dataSource.getRepository(ChapitreEntity);
  const anneeRepo = dataSource.getRepository(AnneeAcademiqueEntity);
  const semestreRepo = dataSource.getRepository(SemestreEntity);
  const edtRepo = dataSource.getRepository(EmploiDuTempsEntity);
  const seanceRepo = dataSource.getRepository(SeanceEntity);
  const inscriptionRepo = dataSource.getRepository(InscriptionEntity);
  const bureauRepo = dataSource.getRepository(BureauDeClasseEntity);
  const presenceRepo = dataSource.getRepository(PresenceEntity);
  const ficheRepo = dataSource.getRepository(FicheDeCoursEntity);

  // ---- Comptes de démo déjà créés par `npm run seed` - on les récupère plutôt que d'en recréer. ----
  const direction = await utilisateursRepo.findOneOrFail({ where: { identifiant: "DIRECTION" } });
  const scolarite = await utilisateursRepo.findOneOrFail({ where: { identifiant: "SCOLARITE" } });
  const ens0001 = await enseignantRepo.findOneOrFail({ where: { identifiant: "ENS-0001" } });
  const ciras0001 = await etudiantRepo.findOneOrFail({ where: { identifiant: "CIRAS-0001" } });
  void direction;
  void scolarite;

  // ---- Année académique / semestres ----
  // CIRAS : toutes les licences démarrent au même moment ; les masters ont leur propre rentrée (décalée ici de
  // deux semaines, à titre illustratif - la Direction ajuste les vraies dates via « Structure académique »).
  const annee: AnneeAcademiqueEntity = { id: genererId("ann"), libelle: `${anneeDebut}-${anneeDebut + 1}`, dateDebut: `${anneeDebut}-09-01`, dateFin: `${anneeDebut + 1}-07-15` };
  await anneeRepo.insert(annee);
  const s1: SemestreEntity = { id: genererId("sem"), anneeId: annee.id, annee, libelle: "Semestre 1", cycle: "licence", ordre: 1, dateDebut: `${anneeDebut}-09-01`, dateFin: `${anneeDebut + 1}-01-31` };
  const s2: SemestreEntity = { id: genererId("sem"), anneeId: annee.id, annee, libelle: "Semestre 2", cycle: "licence", ordre: 2, dateDebut: `${anneeDebut + 1}-02-01`, dateFin: `${anneeDebut + 1}-07-15` };
  const sm1: SemestreEntity = { id: genererId("sem"), anneeId: annee.id, annee, libelle: "Semestre 1", cycle: "master", ordre: 1, dateDebut: `${anneeDebut}-09-15`, dateFin: `${anneeDebut + 1}-02-14` };
  const sm2: SemestreEntity = { id: genererId("sem"), anneeId: annee.id, annee, libelle: "Semestre 2", cycle: "master", ordre: 2, dateDebut: `${anneeDebut + 1}-02-15`, dateFin: `${anneeDebut + 1}-07-31` };
  await semestreRepo.insert([s1, s2, sm1, sm2].map(({ annee: _a, ...s }) => s));

  // ---- Enseignants (ENS-0001 existe déjà) ----
  const enseignant = (matricule: string, nom: string, prenom: string, specialite: string, contact: string): EnseignantEntity =>
    ({ id: genererId("usr"), identifiant: matricule, matricule, nom, prenom, specialite, roleAdministratif: null, contact, statutCompte: "actif", motDePasseAChanger: false, motDePasseHash, dernierAcces: null, identifiantAppareil: null } as EnseignantEntity);
  const sylla = enseignant("ENS-0002", "Sylla", "Karim", "Génie logiciel", "+242066100002");
  const diop = enseignant("ENS-0003", "Diop", "Awa", "Bases de données", "+242066100003");
  const sow = enseignant("ENS-0004", "Sow", "Kader", "Mathématiques appliquées", "+242066100004");
  const fall = enseignant("ENS-0005", "Fall", "Abdou", "Réseaux", "+242066100005");
  const toure = enseignant("ENS-0006", "Touré", "Ibrahima", "Systèmes", "+242066100006");
  const mabiala = enseignant("ENS-0007", "Mabiala", "Grâce", "Cybersécurité", "+242066100007");
  const ndiaye = ens0001;
  await enseignantRepo.insert([sylla, diop, sow, fall, toure, mabiala]);
  await dataSource.query(
    `INSERT INTO sequences (key, value) VALUES ('enseignant_matricule', 7) ON CONFLICT (key) DO UPDATE SET value = GREATEST(sequences.value, EXCLUDED.value)`,
  );

  // ---- Structure académique ----
  // Trois départements : le département de mathématiques n'a pas de classe à lui, mais porte les UE de maths
  // enseignées en GL et en RT (une UE appartient à son département, pas à celui de la classe qui la suit).
  const gl = { id: genererId("dep"), nom: "Génie Logiciel", code: "GL" } as DepartementEntity;
  const rt = { id: genererId("dep"), nom: "Réseaux & Télécoms", code: "RT" } as DepartementEntity;
  const ma = { id: genererId("dep"), nom: "Mathématiques", code: "MA" } as DepartementEntity;
  await departementRepo.insert([gl, rt, ma]);
  // Chaque enseignant appartient à un département ; chaque département a un chef qui en est membre.
  for (const [dep, membres] of [[gl, [ndiaye, sylla, diop, mabiala]], [rt, [fall, toure]], [ma, [sow]]] as const) {
    for (const m of membres) await enseignantRepo.update({ id: m.id }, { departementId: dep.id });
  }
  await departementRepo.update({ id: gl.id }, { chefId: sylla.id });
  await departementRepo.update({ id: rt.id }, { chefId: fall.id });
  await departementRepo.update({ id: ma.id }, { chefId: sow.id });

  const classe = (nom: string, filiere: string, niveau: ClasseEntity["niveau"], departementId: string, codeMatricule: string): ClasseEntity =>
    ({ id: genererId("cls"), nom, filiere, niveau, departementId, codeMatricule } as ClasseEntity);
  const l3gl = classe("L3 Génie Logiciel", "Génie Logiciel", "L3", gl.id, "LC");
  const m1gl = classe("M1 Génie Logiciel", "Génie Logiciel", "M1", gl.id, "MC");
  const l2rt = classe("L2 Réseaux & Télécoms", "Réseaux & Télécoms", "L2", rt.id, "RT");
  await classeRepo.insert([l3gl, m1gl, l2rt]);

  const salle = (nom: string, capacite: number, batiment: string): SalleEntity => ({ id: genererId("sal"), nom, capacite, batiment });
  const s102 = salle("Salle 102", 40, "Bâtiment A");
  const s105 = salle("Salle 105", 40, "Bâtiment A");
  const s204 = salle("Salle 204", 40, "Bâtiment B");
  const labo1 = salle("Labo Info 1", 24, "Bâtiment B");
  const labo2 = salle("Labo Info 2", 24, "Bâtiment B");
  await salleRepo.insert([s102, s105, s204, labo1, labo2]);

  const chapitresAInserer: ChapitreEntity[] = [];
  const ue = (code: string, nom: string, semestreLmd: number, volumeHoraire: number, departementId: string, titulaireId: string | null): UeEntity => {
    const u = { id: genererId("ue"), code, nom, semestreLmd, volumeHoraire, departementId, titulaireId } as UeEntity;
    let ordre = 1;
    for (const [titre, objectif, sous] of PROGRAMMES[code] ?? []) {
      const parent = { id: genererId("chp"), ueId: u.id, parentId: null, titre, objectifPedagogique: objectif, ordre: ordre++ } as ChapitreEntity;
      chapitresAInserer.push(parent);
      (sous ?? []).forEach(([t, o], i) => chapitresAInserer.push({ id: genererId("chp"), ueId: u.id, parentId: parent.id, titre: t, objectifPedagogique: o, ordre: i + 1 } as ChapitreEntity));
    }
    return u;
  };
  // Une UE = un semestre du parcours : L2 en S3/S4, L3 en S5/S6, M1 en S7/S8.
  const gl301 = ue("GL-301", "Algorithmique avancée", 5, 45, gl.id, ndiaye.id);
  const gl305 = ue("GL-305", "Génie logiciel et UML", 5, 40, gl.id, sylla.id);
  const gl310 = ue("GL-310", "Bases de données avancées", 5, 40, gl.id, diop.id);
  const gl320 = ue("GL-320", "Recherche opérationnelle", 5, 30, ma.id, sow.id);
  const gl330 = ue("GL-330", "Développement web avancé", 6, 45, gl.id, ndiaye.id);
  const gl340 = ue("GL-340", "Compilation", 6, 40, gl.id, sylla.id);
  const gl350 = ue("GL-350", "Systèmes distribués", 6, 40, gl.id, diop.id);
  const ma360 = ue("MA-360", "Probabilités et statistique", 6, 30, ma.id, sow.id);
  const gl401 = ue("GL-401", "Architecture logicielle", 7, 50, gl.id, sylla.id);
  const gl410 = ue("GL-410", "Ingénierie des données", 7, 40, gl.id, diop.id);
  const gl420 = ue("GL-420", "Cloud et DevOps", 7, 40, gl.id, toure.id);
  const gl430 = ue("GL-430", "Sécurité applicative", 8, 40, gl.id, mabiala.id);
  const gl440 = ue("GL-440", "Gestion de projet agile", 8, 50, gl.id, sylla.id);
  const gl450 = ue("GL-450", "Intelligence artificielle", 8, 40, gl.id, diop.id);
  const rt201 = ue("RT-201", "Mathématiques discrètes", 3, 30, ma.id, sow.id);
  const rt210 = ue("RT-210", "Réseaux avancés", 3, 50, rt.id, fall.id);
  const rt220 = ue("RT-220", "Systèmes d'exploitation", 3, 40, rt.id, toure.id);
  const ma250 = ue("MA-250", "Analyse numérique", 4, 30, ma.id, sow.id);
  const rt230 = ue("RT-230", "Transmission et signaux", 4, 40, rt.id, toure.id);
  const rt240 = ue("RT-240", "Programmation réseau", 4, 50, rt.id, fall.id);
  await ueRepo.insert([gl301, gl305, gl310, gl320, gl330, gl340, gl350, ma360, gl401, gl410, gl420, gl430, gl440, gl450, rt201, rt210, rt220, ma250, rt230, rt240]);
  await chapitreRepo.insert(chapitresAInserer.filter((c) => c.parentId === null));
  await chapitreRepo.insert(chapitresAInserer.filter((c) => c.parentId !== null));

  // ---- Étudiants, parents, inscriptions ----
  // CIRAS-0001 (ancien format, seed minimal) existe déjà ; les nouveaux suivent le format de la carte d'étudiant
  // (« 24LC05 », voir dossier/matricule.ts), avec un compteur par préfixe comme l'application.
  let sequence = 2; // sert seulement à rendre les numéros de téléphone uniques
  const classesDemo = new Map([l3gl, m1gl, l2rt].map((c) => [c.id, c]));
  const compteurs = new Map<string, number>();
  const nouveauxEtudiants: EtudiantEntity[] = [];
  const parents: ParentEntity[] = [];
  const inscriptions: InscriptionEntity[] = [];
  const parentesEtudiant: [string, string][] = []; // [etudiantId, parentId]

  const etudiant = (nom: string, prenom: string, classeId: string, parentInfo: [string, string, string], statutCompte: EtudiantEntity["statutCompte"] = "actif") => {
    const prefixe = prefixeMatricule(annee, classesDemo.get(classeId)!);
    compteurs.set(prefixe, (compteurs.get(prefixe) ?? 0) + 1);
    const matricule = formaterMatricule(prefixe, compteurs.get(prefixe)!);
    sequence++;
    const contact = `+24206555${String(sequence).padStart(4, "0")}`;
    const e = {
      id: genererId("usr"),
      identifiant: matricule,
      matricule,
      nom,
      prenom,
      contact,
      dateNaissance: `${2002 + Math.floor(hasard() * 4)}-${pad(1 + Math.floor(hasard() * 12))}-${pad(1 + Math.floor(hasard() * 28))}`,
      statutCompte,
      motDePasseAChanger: false,
      motDePasseHash,
      dernierAcces: null,
      identifiantAppareil: null,
    } as EtudiantEntity;
    nouveauxEtudiants.push(e);
    inscriptions.push({ id: genererId("ins"), etudiantId: e.id, classeId, anneeId: annee.id, dateInscription: `${anneeDebut}-08-${pad(18 + Math.floor(hasard() * 10))}`, statut: "actif" } as InscriptionEntity);
    const [parentPrenom, lien, parentContact] = parentInfo;
    const p = { id: genererId("par"), nom, prenom: parentPrenom, contact: parentContact, lienFiliation: lien } as ParentEntity;
    parents.push(p);
    parentesEtudiant.push([e.id, p.id]);
    return e;
  };

  const mabika = etudiant("Mabika", "Christ", l3gl.id, ["Albert", "Père", "+242055100001"]);
  const nkounkou = etudiant("Nkounkou", "Divine", l3gl.id, ["Hélène", "Mère", "+242055100002"]);
  const moukala = etudiant("Moukala", "Grâce", l3gl.id, ["Joseph", "Père", "+242055100003"]);
  etudiant("Loubaki", "Prince", l3gl.id, ["Marie", "Mère", "+242055100004"]);
  etudiant("Bakouma", "Exaucée", l3gl.id, ["Paul", "Tuteur", "+242055100005"]);
  etudiant("Ngoma", "Merveille", l3gl.id, ["Odile", "Mère", "+242055100006"]);
  etudiant("Mampouya", "Josué", l3gl.id, ["André", "Père", "+242055100007"]);
  etudiant("Samba", "Ornella", l3gl.id, ["Rose", "Mère", "+242055100008"]);
  const itoua = etudiant("Itoua", "Jordy", l3gl.id, ["Clément", "Père", "+242055100009"]);
  etudiant("Okemba", "Chancelvie", l3gl.id, ["Irène", "Mère", "+242055100010"]);

  const obambi = etudiant("Obambi", "Nathan", m1gl.id, ["Richard", "Père", "+242055100015"]);
  etudiant("Ekouya", "Sarah", m1gl.id, ["Jeanne", "Mère", "+242055100016"]);
  etudiant("Moutsinga", "Kevin", m1gl.id, ["Gilbert", "Père", "+242055100017"]);
  etudiant("Bouanga", "Lydie", m1gl.id, ["Pauline", "Mère", "+242055100018"]);
  etudiant("Ndinga", "Ruth", m1gl.id, ["Samuel", "Père", "+242055100019"]);
  etudiant("Malonga", "Yves", m1gl.id, ["Brigitte", "Mère", "+242055100020"]);

  const mavoungou = etudiant("Mavoungou", "Steve", l2rt.id, ["Bernard", "Père", "+242055100025"]);
  const ondongo = etudiant("Ondongo", "Anaïs", l2rt.id, ["Claire", "Mère", "+242055100026"]);
  etudiant("Mouanda", "Hervé", l2rt.id, ["Jacques", "Père", "+242055100027"]);
  etudiant("Nzaba", "Mireille", l2rt.id, ["Thérèse", "Mère", "+242055100028"]);
  etudiant("Ibara", "Junior", l2rt.id, ["Pierre", "Père", "+242055100029"]);
  etudiant("Mbou", "Sandrine", l2rt.id, ["Anne", "Mère", "+242055100030"]);
  etudiant("Ossete", "Patrick", l2rt.id, ["Michel", "Père", "+242055100031"]);
  etudiant("Goma", "Nadège", l2rt.id, ["Simone", "Mère", "+242055100034"], "suspendu");

  await etudiantRepo.insert(nouveauxEtudiants);
  await parentRepo.insert(parents);
  for (const [prefixe, valeur] of compteurs) {
    await dataSource.query(`INSERT INTO sequences (key, value) VALUES ($1, $2) ON CONFLICT (key) DO UPDATE SET value = GREATEST(sequences.value, EXCLUDED.value)`, [`etudiant_matricule_${prefixe}`, valeur]);
  }
  for (const [etudiantId, parentId] of parentesEtudiant) {
    await dataSource.createQueryBuilder().relation(EtudiantEntity, "parents").of(etudiantId).add(parentId);
  }
  // CIRAS-0001 (compte de démo déjà existant) rejoint L3 GL avec sa propre inscription.
  inscriptions.push({ id: genererId("ins"), etudiantId: ciras0001.id, classeId: l3gl.id, anneeId: annee.id, dateInscription: `${anneeDebut}-08-20`, statut: "actif" } as InscriptionEntity);
  await inscriptionRepo.insert(inscriptions);

  const dateElection = `${anneeDebut}-09-10`;
  await bureauRepo.insert([
    { id: genererId("bur"), classeId: l3gl.id, anneeId: annee.id, etudiantId: mabika.id, role: "delegue", dateElection },
    { id: genererId("bur"), classeId: l3gl.id, anneeId: annee.id, etudiantId: moukala.id, role: "sous_delegue", dateElection },
    { id: genererId("bur"), classeId: m1gl.id, anneeId: annee.id, etudiantId: obambi.id, role: "delegue", dateElection },
    { id: genererId("bur"), classeId: l2rt.id, anneeId: annee.id, etudiantId: mavoungou.id, role: "delegue", dateElection },
  ] as BureauDeClasseEntity[]);

  // ---- Emploi du temps ----
  const A: [string, string] = ["08:00", "10:00"];
  const B: [string, string] = ["10:15", "12:15"];
  const C: [string, string] = ["13:30", "15:30"];
  const D: [string, string] = ["15:45", "17:45"];
  type Ligne = [Jour, [string, string], UeEntity, EnseignantEntity, ClasseEntity, SalleEntity];
  const grille: Ligne[] = [
    ["lundi", A, gl301, ndiaye, l3gl, s102],
    ["lundi", C, gl305, sylla, l3gl, s102],
    ["mardi", A, gl310, diop, l3gl, labo1],
    ["mardi", C, gl320, sow, l3gl, s102],
    ["mercredi", B, gl301, ndiaye, l3gl, s102],
    ["jeudi", A, gl305, sylla, l3gl, s102],
    ["jeudi", C, gl310, diop, l3gl, labo1],
    ["vendredi", B, gl320, sow, l3gl, s102],
    ["lundi", A, gl401, sylla, m1gl, s204],
    ["lundi", C, gl420, toure, m1gl, labo2],
    ["mardi", B, gl410, diop, m1gl, s204],
    ["mercredi", A, gl401, sylla, m1gl, s204],
    ["mercredi", C, gl420, toure, m1gl, labo2],
    ["jeudi", B, gl410, diop, m1gl, s204],
    ["vendredi", A, gl401, sylla, m1gl, s204],
    ["lundi", B, rt210, fall, l2rt, labo2],
    ["mardi", A, rt220, toure, l2rt, labo2],
    ["mardi", D, rt201, sow, l2rt, s105],
    ["mercredi", A, rt210, fall, l2rt, labo1],
    ["jeudi", A, rt220, toure, l2rt, labo2],
    ["vendredi", A, rt201, sow, l2rt, s105],
    ["vendredi", C, rt210, fall, l2rt, labo2],
  ];
  // 2e période : mêmes heures, UE du semestre pair (S4, S6, S8). Chaque UE remplace celle de la 1re période
  // au même enseignant, sauf Sécurité applicative (Mabiala, à la place de Touré) : aucun enseignant en double.
  const enSemestrePair = new Map<UeEntity, [UeEntity, EnseignantEntity]>([
    [gl301, [gl330, ndiaye]], [gl305, [gl340, sylla]], [gl310, [gl350, diop]], [gl320, [ma360, sow]],
    [gl401, [gl440, sylla]], [gl410, [gl450, diop]], [gl420, [gl430, mabiala]],
    [rt201, [ma250, sow]], [rt210, [rt240, fall]], [rt220, [rt230, toure]],
  ]);
  const grille2: Ligne[] = grille.map(([jour, heures, u, , cls, sal]) => {
    const [u2, ens2] = enSemestrePair.get(u)!;
    return [jour, heures, u2, ens2, cls, sal];
  });

  const statutPour = (semestre: SemestreEntity) => (semestre.dateDebut <= aujourdhui ? "publie" : "brouillon");
  // Chaque créneau pointe vers le semestre du CYCLE de sa classe : m1gl (master) sur sm1/sm2, l3gl/l2rt
  // (licence) sur s1/s2 - jamais le même calendrier pour les deux, voir le commentaire plus haut.
  const semestreDeLaClasse = (cls: ClasseEntity, ordreDansLeCycle: 1 | 2) => (cycleDuNiveau(cls.niveau) === "master" ? (ordreDansLeCycle === 1 ? sm1 : sm2) : ordreDansLeCycle === 1 ? s1 : s2);
  const creneaux: EmploiDuTempsEntity[] = [];
  for (const ordreDansLeCycle of [1, 2] as const) {
    for (const [jour, [heureDebut, heureFin], u, ens, cls, sal] of ordreDansLeCycle === 1 ? grille : grille2) {
      const semestre = semestreDeLaClasse(cls, ordreDansLeCycle);
      creneaux.push({
        id: genererId("edt"),
        jour,
        heureDebut,
        heureFin,
        statut: statutPour(semestre),
        ueId: u.id,
        enseignantId: ens.id,
        classeId: cls.id,
        salleId: sal.id,
        semestreId: semestre.id,
      } as EmploiDuTempsEntity);
    }
  }
  await edtRepo.insert(creneaux);

  const semestreParId = new Map([s1, s2, sm1, sm2].map((s) => [s.id, s]));
  const seancesAInserer: SeanceEntity[] = [];
  for (const edt of creneaux) {
    if (edt.statut !== "publie") continue;
    const semestre = semestreParId.get(edt.semestreId)!;
    for (const date of datesDesSeances(edt.jour, semestre.dateDebut, semestre.dateFin)) {
      seancesAInserer.push({
        id: genererId("sea"),
        emploiDuTempsId: edt.id,
        date,
        heureDebut: edt.heureDebut,
        heureFin: edt.heureFin,
        statut: "prevue",
        horodatageDemarrage: null,
        horodatageCloture: null,
        secretSeance: null,
        remplacantId: null,
        salleId: null,
        reportDeId: null,
      } as SeanceEntity);
    }
  }

  // ---- Historique : séances passées, présences, fiches de cours ----
  const classeDeCreneau = new Map(creneaux.map((c) => [c.id, c]));
  const decrocheurs = new Set([itoua.id]);
  const delegueDe: Record<string, string> = { [l3gl.id]: mabika.id, [m1gl.id]: obambi.id, [l2rt.id]: mavoungou.id };
  const inscritsParClasse = new Map<string, string[]>();
  for (const ins of inscriptions) {
    if (!inscritsParClasse.has(ins.classeId)) inscritsParClasse.set(ins.classeId, []);
    inscritsParClasse.get(ins.classeId)!.push(ins.etudiantId);
  }
  const chapitresParUe = new Map<string, ChapitreEntity[]>();
  for (const c of chapitresAInserer) {
    if (!chapitresParUe.has(c.ueId)) chapitresParUe.set(c.ueId, []);
    chapitresParUe.get(c.ueId)!.push(c);
  }
  const feuillesDe = (ueId: string) => {
    const chapitres = chapitresParUe.get(ueId) ?? [];
    const racines = chapitres.filter((c) => !c.parentId).sort((a, b) => a.ordre - b.ordre);
    return racines.flatMap((r) => {
      const enfants = chapitres.filter((c) => c.parentId === r.id).sort((a, b) => a.ordre - b.ordre);
      return enfants.length ? enfants : [r];
    });
  };

  const passees = seancesAInserer.filter((s) => s.date < aujourdhui).sort((a, b) => (a.date + a.heureDebut).localeCompare(b.date + b.heureDebut));
  const curseurs: Record<string, number> = {};
  const presencesAInserer: PresenceEntity[] = [];
  const fichesAInserer: FicheDeCoursEntity[] = [];
  const fichesChapitres: [string, string][] = [];
  let ficheAContester: FicheDeCoursEntity | undefined;

  for (const seance of passees) {
    const edt = classeDeCreneau.get(seance.emploiDuTempsId)!;
    const debut = combinerDateHeure(seance.date, seance.heureDebut);
    seance.statut = "effectuee";
    seance.horodatageDemarrage = new Date(debut.getTime() + (2 + Math.floor(hasard() * 6)) * 60_000);
    seance.horodatageCloture = new Date(combinerDateHeure(seance.date, seance.heureFin).getTime() - (3 + Math.floor(hasard() * 10)) * 60_000);

    for (const etudiantId of inscritsParClasse.get(edt.classeId) ?? []) {
      const seuil = decrocheurs.has(etudiantId) ? 0.35 : 0.08;
      const absent = hasard() < seuil;
      const heure = new Date(debut.getTime() + (3 + Math.floor(hasard() * 12)) * 60_000);
      presencesAInserer.push({
        id: genererId("pre"),
        seanceId: seance.id,
        etudiantId,
        statut: absent ? "absent" : "present",
        heureValidation: heure,
        modeValidation: !absent && hasard() < 0.06 ? "manuel" : "automatique",
        sansTelephone: false,
        motifJustificatif: null,
        dateValidationJustificatif: null,
        statutValidationJustificatif: null,
      } as PresenceEntity);
    }

    const cle = `${edt.classeId}:${edt.ueId}`;
    const feuilles = feuillesDe(edt.ueId);
    if (feuilles.length === 0 || !delegueDe[edt.classeId]) continue;
    const index = Math.min(Math.floor((curseurs[cle] ?? 0) / 2), feuilles.length - 1);
    curseurs[cle] = (curseurs[cle] ?? 0) + 1;
    const chapitre = feuilles[index];
    const recente = seance.date >= ajouterJours(aujourdhui, -2);
    const fiche = {
      id: genererId("fic"),
      seanceId: seance.id,
      redacteurId: delegueDe[edt.classeId],
      signataireId: edt.enseignantId,
      contenuTraite: `${chapitre.titre} : ${chapitre.objectifPedagogique.charAt(0).toLowerCase()}${chapitre.objectifPedagogique.slice(1)}. Exercices d'application en fin de séance.`,
      dateSaisie: debut,
      remarques: hasard() < 0.12 ? "Vidéoprojecteur indisponible, cours donné au tableau." : "",
      dateSignature: recente ? null : combinerDateHeure(ajouterJours(seance.date, 1), "08:00"),
      statutSignature: recente ? "en_attente" : "signe",
      motifContestation: null,
      signature: null,
      empreinteSignature: null,
    } as FicheDeCoursEntity;
    if (fiche.statutSignature === "signe") {
      const signature: SignatureManuscrite = { traits: [[100, 100, 400, 300, 700, 120, 900, 350]] };
      fiche.signature = signature;
      fiche.empreinteSignature = empreinteSignature({ id: fiche.id, seanceId: fiche.seanceId, signataireId: fiche.signataireId, contenuTraite: fiche.contenuTraite, remarques: fiche.remarques, chapitreIds: [chapitre.id] }, signature, (fiche.dateSignature as Date).toISOString());
    }
    fichesAInserer.push(fiche);
    fichesChapitres.push([fiche.id, chapitre.id]);
    if (!ficheAContester && edt.ueId === gl305.id && edt.classeId === l3gl.id && fiche.statutSignature === "signe") ficheAContester = fiche;
  }

  if (ficheAContester) {
    ficheAContester.statutSignature = "conteste";
    ficheAContester.dateSignature = null;
    ficheAContester.signature = null;
    ficheAContester.empreinteSignature = null;
    ficheAContester.motifContestation = "Le diagramme de séquence n'a été qu'introduit : merci de ne cocher que le chapitre effectivement traité.";
  }

  // Insertion par lots (des centaines de lignes, un semestre entier) - APRÈS la boucle de l'historique, qui passe
  // les séances passées à « effectuee » avec leurs horodatages : insérées avant, elles restaient toutes « prevue »
  // en base malgré leurs présences et leurs fiches (tableau de bord, cahier de texte et avancement vides).
  for (let i = 0; i < seancesAInserer.length; i += 200) await seanceRepo.insert(seancesAInserer.slice(i, i + 200));
  for (let i = 0; i < presencesAInserer.length; i += 200) await presenceRepo.insert(presencesAInserer.slice(i, i + 200));
  for (let i = 0; i < fichesAInserer.length; i += 200) await ficheRepo.insert(fichesAInserer.slice(i, i + 200));
  for (const [ficheId, chapitreId] of fichesChapitres) {
    await dataSource.createQueryBuilder().relation(FicheDeCoursEntity, "chapitres").of(ficheId).add(chapitreId);
  }

  // ---- Justificatifs (CU4/CU14) : quelques absences avec motif, sans fichier (pas de bucket en seed). ----
  const absencesDe = (etudiantId: string) =>
    presencesAInserer.filter((p) => p.etudiantId === etudiantId && p.statut === "absent").sort((a, b) => a.heureValidation.getTime() - b.heureValidation.getTime());
  const justifier = (etudiantId: string, rang: number, motif: string, statut: "en_attente" | "valide" | "refuse") => {
    const cible = absencesDe(etudiantId)[rang];
    if (!cible) return;
    cible.motifJustificatif = motif;
    cible.statutValidationJustificatif = statut;
    if (statut !== "en_attente") {
      cible.dateValidationJustificatif = new Date(cible.heureValidation.getTime() + 2 * 86_400_000);
      if (statut === "valide") cible.statut = "absent_justifie";
    }
  };
  justifier(nkounkou.id, 0, "Consultation médicale", "valide");
  justifier(nkounkou.id, 1, "Décès d'un proche", "en_attente");
  justifier(itoua.id, 0, "Panne de transport", "refuse");
  justifier(ondongo.id, 0, "Rendez-vous administratif", "en_attente");
  await presenceRepo.save(presencesAInserer.filter((p) => p.motifJustificatif !== null));

  // ---- Séance de démonstration du jour (CU23), prête à être démarrée ----
  const semestreDuJour = [s1, s2].find((s) => s.dateDebut <= aujourdhui && aujourdhui <= s.dateFin) ?? s1;
  const creneauDemo = creneaux.find((e) => (e.ueId === gl301.id || e.ueId === gl330.id) && e.classeId === l3gl.id && e.semestreId === semestreDuJour.id);
  if (creneauDemo) {
    const debutDemo = new Date(maintenant.getTime() - 5 * 60_000);
    debutDemo.setSeconds(0, 0);
    const finDemo = new Date(debutDemo.getTime() + 2 * 60 * 60_000);
    const seanceExistante = await seanceRepo.findOne({ where: { emploiDuTempsId: creneauDemo.id, date: aujourdhui } });
    const heureDebut = heureHM(debutDemo);
    const heureFin = dateISO(finDemo) === aujourdhui ? heureHM(finDemo) : "23:59";
    if (heureFin <= heureDebut) {
      console.log("Séance de démonstration du jour non créée : trop tard dans la journée.");
    } else if (seanceExistante) {
      await seanceRepo.update(seanceExistante.id, { statut: "prevue", heureDebut, heureFin, horodatageDemarrage: null, horodatageCloture: null });
    } else {
      await seanceRepo.insert({ id: genererId("sea"), emploiDuTempsId: creneauDemo.id, date: aujourdhui, heureDebut, heureFin, statut: "prevue", horodatageDemarrage: null, horodatageCloture: null, secretSeance: null, remplacantId: null, salleId: null, reportDeId: null } as SeanceEntity);
    }
  }

  await dataSource.destroy();
  console.log(`\nJeu de démonstration reconstruit : ${nouveauxEtudiants.length + 1} étudiants, ${seancesAInserer.length} séances, ${presencesAInserer.length} présences, ${fichesAInserer.length} fiches de cours.`);
  console.log(`Mot de passe (comptes de démo, ${MOT_DE_PASSE_DEMO}) inchangé.`);
}

await main();
