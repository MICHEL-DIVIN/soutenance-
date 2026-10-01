import fs from "node:fs";
import path from "node:path";
import type {
  Chapitre,
  Classe,
  EmploiDuTemps,
  Etudiant,
  Enseignant,
  Jour,
  Niveau,
  Presence,
  Salle,
  Semestre,
  UE,
} from "@/lib/domain";
import { ajouterJours, dateHeure, dateISO, heureHM, pad } from "@/lib/dates";
import type { Base, UtilisateurStocke } from "./db";
import { DOSSIER_JUSTIFICATIFS } from "./chemins";
import { genererSeances, inscritsDeSeance, creneauDe, enseignantDeSeance } from "./regles";
import { hacherMotDePasse, nouvelId } from "./securite";
import { empreinteSignature, signatureDemo } from "./signature-serveur";

export const MOT_DE_PASSE_DEMO = "Ciras2026";
export const MOT_DE_PASSE_TEMPORAIRE_DEMO = "Temp2026";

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

function echapperPdf(texte: string): string {
  return texte.replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)");
}

/** PDF d'une page, texte seul — sert de pièce justificative de démonstration. */
export function pdfTexte(lignes: string[]): Buffer {
  const contenu = lignes
    .map((l, i) => `BT /F1 ${i === 0 ? 18 : 12} Tf 72 ${770 - i * 26} Td (${echapperPdf(l)}) Tj ET`)
    .join("\n");
  const objets = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>",
    `<< /Length ${Buffer.byteLength(contenu, "latin1")} >>\nstream\n${contenu}\nendstream`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>",
  ];
  let sortie = "%PDF-1.4\n";
  const positions: number[] = [];
  objets.forEach((objet, i) => {
    positions.push(Buffer.byteLength(sortie, "latin1"));
    sortie += `${i + 1} 0 obj\n${objet}\nendobj\n`;
  });
  const xref = Buffer.byteLength(sortie, "latin1");
  sortie += `xref\n0 ${objets.length + 1}\n0000000000 65535 f \n`;
  sortie += positions.map((p) => `${String(p).padStart(10, "0")} 00000 n \n`).join("");
  sortie += `trailer\n<< /Size ${objets.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  return Buffer.from(sortie, "latin1");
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
};

export function construireJeuDeDemonstration(maintenant: Date = new Date()): Base {
  const hasard = generateur(20260917);
  const aujourdhui = dateISO(maintenant);
  const hashDemo = hacherMotDePasse(MOT_DE_PASSE_DEMO);
  const anneeDebut = maintenant.getMonth() >= 8 ? maintenant.getFullYear() : maintenant.getFullYear() - 1;

  const base: Base = {
    version: 1,
    utilisateurs: [],
    parents: [],
    departements: [],
    classes: [],
    ues: [],
    chapitres: [],
    annees: [],
    semestres: [],
    inscriptions: [],
    emploisDuTemps: [],
    seances: [],
    salles: [],
    presences: [],
    fiches: [],
    bureaux: [],
    sessions: [],
    codes: [],
    envois: [],
  };

  // ---- Configuration initiale (hors cas d'utilisation, section 6) ----
  const annee = {
    id: nouvelId("ann"),
    libelle: `${anneeDebut}-${anneeDebut + 1}`,
    dateDebut: `${anneeDebut}-09-01`,
    dateFin: `${anneeDebut + 1}-07-15`,
  };
  base.annees.push(annee);
  const s1: Semestre = { id: nouvelId("sem"), anneeId: annee.id, libelle: "Semestre 1", cycle: "licence", ordre: 1, dateDebut: `${anneeDebut}-09-01`, dateFin: `${anneeDebut + 1}-01-31` };
  const s2: Semestre = { id: nouvelId("sem"), anneeId: annee.id, libelle: "Semestre 2", cycle: "licence", ordre: 2, dateDebut: `${anneeDebut + 1}-02-01`, dateFin: `${anneeDebut + 1}-07-15` };
  base.semestres.push(s1, s2);

  const compte = (u: Omit<UtilisateurStocke, "dernierAcces" | "motDePasseHash" | "identifiantAppareil" | "motDePasseAChanger" | "statutCompte"> & Partial<UtilisateurStocke>): UtilisateurStocke => {
    const complet = {
      dernierAcces: null,
      motDePasseHash: hashDemo,
      identifiantAppareil: null,
      motDePasseAChanger: false,
      statutCompte: "actif",
      ...u,
    } as UtilisateurStocke;
    base.utilisateurs.push(complet);
    return complet;
  };

  compte({ id: nouvelId("usr"), type: "personnel", identifiant: "direction", nom: "Bakala", prenom: "Jean-Pierre", contact: "+242066000101", fonction: "Direction" });
  compte({ id: nouvelId("usr"), type: "personnel", identifiant: "scolarite", nom: "Ndong", prenom: "Camille", contact: "+242066000102", fonction: "Gestionnaire de scolarité" });

  const enseignant = (matricule: string, nom: string, prenom: string, specialite: string, contact: string, extra: Partial<UtilisateurStocke> = {}) =>
    compte({ id: nouvelId("usr"), type: "enseignant", identifiant: matricule, matricule, nom, prenom, specialite, roleAdministratif: null, contact, ...extra }) as Enseignant & UtilisateurStocke;

  const ndiaye = enseignant("ENS-0001", "Ndiaye", "Moussa", "Algorithmique", "+242066100001");
  const sylla = enseignant("ENS-0002", "Sylla", "Karim", "Génie logiciel", "+242066100002");
  const diop = enseignant("ENS-0003", "Diop", "Awa", "Bases de données", "+242066100003");
  const sow = enseignant("ENS-0004", "Sow", "Kader", "Mathématiques appliquées", "+242066100004");
  const fall = enseignant("ENS-0005", "Fall", "Abdou", "Réseaux", "+242066100005");
  const toure = enseignant("ENS-0006", "Touré", "Ibrahima", "Systèmes", "+242066100006");
  const mabiala = enseignant("ENS-0007", "Mabiala", "Grâce", "Cybersécurité", "+242066100007", {
    motDePasseHash: hacherMotDePasse(MOT_DE_PASSE_TEMPORAIRE_DEMO),
    motDePasseAChanger: true,
  });

  // ---- Structure académique (CU10) ----
  const gl = { id: nouvelId("dep"), nom: "Génie Logiciel", code: "GL" };
  const rt = { id: nouvelId("dep"), nom: "Réseaux & Télécoms", code: "RT" };
  base.departements.push(gl, rt);

  const classe = (nom: string, filiere: string, niveau: Niveau, departementId: string): Classe => {
    const c = { id: nouvelId("cls"), nom, filiere, niveau, departementId };
    base.classes.push(c);
    return c;
  };
  const l3gl = classe("L3 Génie Logiciel", "Génie Logiciel", "L3", gl.id);
  const m1gl = classe("M1 Génie Logiciel", "Génie Logiciel", "M1", gl.id);
  const l2rt = classe("L2 Réseaux & Télécoms", "Réseaux & Télécoms", "L2", rt.id);

  const salle = (nom: string, capacite: number, batiment: string): Salle => {
    const s = { id: nouvelId("sal"), nom, capacite, batiment };
    base.salles.push(s);
    return s;
  };
  const amphiA = salle("Amphi A", 120, "Bâtiment A");
  const s102 = salle("Salle 102", 40, "Bâtiment A");
  const s105 = salle("Salle 105", 40, "Bâtiment A");
  const s204 = salle("Salle 204", 40, "Bâtiment B");
  const labo1 = salle("Labo Info 1", 24, "Bâtiment B");
  const labo2 = salle("Labo Info 2", 24, "Bâtiment B");
  void amphiA;

  const ue = (code: string, nom: string, volumeHoraire: number, departementId: string, titulaireId: string | null): UE => {
    const u = { id: nouvelId("ue"), code, nom, volumeHoraire, departementId, titulaireId };
    base.ues.push(u);
    let ordre = 1;
    for (const [titre, objectif, sous] of PROGRAMMES[code] ?? []) {
      const parent: Chapitre = { id: nouvelId("chp"), ueId: u.id, parentId: null, titre, objectifPedagogique: objectif, ordre: ordre++ };
      base.chapitres.push(parent);
      (sous ?? []).forEach(([t, o], i) =>
        base.chapitres.push({ id: nouvelId("chp"), ueId: u.id, parentId: parent.id, titre: t, objectifPedagogique: o, ordre: i + 1 })
      );
    }
    return u;
  };
  const gl301 = ue("GL-301", "Algorithmique avancée", 45, gl.id, ndiaye.id);
  const gl305 = ue("GL-305", "Génie logiciel et UML", 40, gl.id, sylla.id);
  const gl310 = ue("GL-310", "Bases de données avancées", 40, gl.id, diop.id);
  const gl320 = ue("GL-320", "Recherche opérationnelle", 30, gl.id, sow.id);
  const gl401 = ue("GL-401", "Architecture logicielle", 50, gl.id, sylla.id);
  const gl410 = ue("GL-410", "Ingénierie des données", 40, gl.id, diop.id);
  const gl420 = ue("GL-420", "Cloud et DevOps", 40, gl.id, toure.id);
  ue("GL-430", "Sécurité applicative", 30, gl.id, null);
  const rt201 = ue("RT-201", "Mathématiques discrètes", 30, rt.id, sow.id);
  const rt210 = ue("RT-210", "Réseaux avancés", 50, rt.id, fall.id);
  const rt220 = ue("RT-220", "Systèmes d'exploitation", 40, rt.id, toure.id);

  // ---- Étudiants, parents, inscriptions (CU9), bureaux (CU15) ----
  let sequence = 1;
  const etudiant = (
    nom: string,
    prenom: string,
    classeId: string,
    options: { statutCompte?: UtilisateurStocke["statutCompte"]; statutInscription?: "actif" | "redoublant"; parent: [string, string, string] }
  ) => {
    const matricule = `CIRAS-${anneeDebut - 1}-${String(sequence++).padStart(4, "0")}`;
    const contact = `+24206555${String(sequence).padStart(4, "0")}`;
    const e = compte({
      id: nouvelId("usr"),
      type: "etudiant",
      identifiant: matricule,
      matricule,
      nom,
      prenom,
      contact,
      dateNaissance: `${2002 + Math.floor(hasard() * 4)}-${pad(1 + Math.floor(hasard() * 12))}-${pad(1 + Math.floor(hasard() * 28))}`,
      statutCompte: options.statutCompte ?? "actif",
      motDePasseHash: options.statutCompte === "en_attente_activation" ? null : hashDemo,
    }) as Etudiant & UtilisateurStocke;
    base.inscriptions.push({
      id: nouvelId("ins"),
      etudiantId: e.id,
      classeId,
      anneeId: annee.id,
      dateInscription: `${anneeDebut}-08-${pad(18 + Math.floor(hasard() * 10))}`,
      statut: options.statutInscription ?? "actif",
    });
    const [parentPrenom, lien, parentContact] = options.parent;
    base.parents.push({ id: nouvelId("par"), nom, prenom: parentPrenom, contact: parentContact, lienFiliation: lien, etudiantIds: [e.id] });
    return e;
  };

  const mabika = etudiant("Mabika", "Christ", l3gl.id, { parent: ["Albert", "Père", "+242055100001"] });
  const nkounkou = etudiant("Nkounkou", "Divine", l3gl.id, { parent: ["Hélène", "Mère", "+242055100002"] });
  const moukala = etudiant("Moukala", "Grâce", l3gl.id, { parent: ["Joseph", "Père", "+242055100003"] });
  etudiant("Loubaki", "Prince", l3gl.id, { parent: ["Marie", "Mère", "+242055100004"] });
  etudiant("Bakouma", "Exaucée", l3gl.id, { parent: ["Paul", "Tuteur", "+242055100005"] });
  etudiant("Ngoma", "Merveille", l3gl.id, { parent: ["Odile", "Mère", "+242055100006"] });
  etudiant("Mampouya", "Josué", l3gl.id, { parent: ["André", "Père", "+242055100007"] });
  etudiant("Samba", "Ornella", l3gl.id, { parent: ["Rose", "Mère", "+242055100008"] });
  const itoua = etudiant("Itoua", "Jordy", l3gl.id, { statutInscription: "redoublant", parent: ["Clément", "Père", "+242055100009"] });
  etudiant("Okemba", "Chancelvie", l3gl.id, { parent: ["Irène", "Mère", "+242055100010"] });
  etudiant("Massamba", "Rodrigue", l3gl.id, { parent: ["Firmin", "Père", "+242055100011"] });
  etudiant("Kimbembe", "Plamedie", l3gl.id, { parent: ["Agathe", "Mère", "+242055100012"] });
  etudiant("Mbemba", "Dorcas", l3gl.id, { parent: ["Luc", "Père", "+242055100013"] });
  etudiant("Nganga", "Élie", l3gl.id, { statutCompte: "en_attente_activation", parent: ["Sylvie", "Mère", "+242055100014"] });

  const obambi = etudiant("Obambi", "Nathan", m1gl.id, { parent: ["Richard", "Père", "+242055100015"] });
  etudiant("Ekouya", "Sarah", m1gl.id, { parent: ["Jeanne", "Mère", "+242055100016"] });
  etudiant("Moutsinga", "Kevin", m1gl.id, { parent: ["Gilbert", "Père", "+242055100017"] });
  etudiant("Bouanga", "Lydie", m1gl.id, { parent: ["Pauline", "Mère", "+242055100018"] });
  etudiant("Ndinga", "Ruth", m1gl.id, { parent: ["Samuel", "Père", "+242055100019"] });
  etudiant("Malonga", "Yves", m1gl.id, { parent: ["Brigitte", "Mère", "+242055100020"] });
  etudiant("Elenga", "Brice", m1gl.id, { parent: ["Victor", "Tuteur", "+242055100021"] });
  etudiant("Bitsindou", "Carine", m1gl.id, { parent: ["Lucie", "Mère", "+242055100022"] });
  etudiant("Makaya", "Fabrice", m1gl.id, { parent: ["Daniel", "Père", "+242055100023"] });
  etudiant("Tchicaya", "Grâce", m1gl.id, { parent: ["Martine", "Mère", "+242055100024"] });

  const mavoungou = etudiant("Mavoungou", "Steve", l2rt.id, { parent: ["Bernard", "Père", "+242055100025"] });
  const ondongo = etudiant("Ondongo", "Anaïs", l2rt.id, { parent: ["Claire", "Mère", "+242055100026"] });
  etudiant("Mouanda", "Hervé", l2rt.id, { parent: ["Jacques", "Père", "+242055100027"] });
  etudiant("Nzaba", "Mireille", l2rt.id, { parent: ["Thérèse", "Mère", "+242055100028"] });
  etudiant("Ibara", "Junior", l2rt.id, { parent: ["Pierre", "Père", "+242055100029"] });
  etudiant("Mbou", "Sandrine", l2rt.id, { parent: ["Anne", "Mère", "+242055100030"] });
  etudiant("Ossete", "Patrick", l2rt.id, { parent: ["Michel", "Père", "+242055100031"] });
  etudiant("Kouka", "Esther", l2rt.id, { parent: ["Julienne", "Mère", "+242055100032"] });
  etudiant("Mapembe", "Luc", l2rt.id, { parent: ["Robert", "Père", "+242055100033"] });
  etudiant("Goma", "Nadège", l2rt.id, { statutCompte: "suspendu", parent: ["Simone", "Mère", "+242055100034"] });
  etudiant("Batantou", "Cédric", l2rt.id, { parent: ["Henri", "Père", "+242055100035"] });
  etudiant("Loemba", "Laetitia", l2rt.id, { parent: ["Cécile", "Mère", "+242055100036"] });

  // Fratrie : un même parent suit deux étudiants (association Parent 0..* — 0..* Etudiant).
  const parentMabika = base.parents.find((p) => p.etudiantIds.includes(mabika.id));
  if (parentMabika) {
    parentMabika.etudiantIds.push(mavoungou.id);
  }

  const dateElection = `${anneeDebut}-09-10`;
  base.bureaux.push(
    { id: nouvelId("bur"), classeId: l3gl.id, anneeId: annee.id, etudiantId: mabika.id, role: "delegue", dateElection },
    { id: nouvelId("bur"), classeId: l3gl.id, anneeId: annee.id, etudiantId: moukala.id, role: "sous_delegue", dateElection },
    { id: nouvelId("bur"), classeId: m1gl.id, anneeId: annee.id, etudiantId: obambi.id, role: "delegue", dateElection },
    { id: nouvelId("bur"), classeId: l2rt.id, anneeId: annee.id, etudiantId: mavoungou.id, role: "delegue", dateElection }
  );

  // ---- Emploi du temps (CU11) ----
  const A: [string, string] = ["08:00", "10:00"];
  const B: [string, string] = ["10:15", "12:15"];
  const C: [string, string] = ["13:30", "15:30"];
  const D: [string, string] = ["15:45", "17:45"];
  type Ligne = [Jour, [string, string], UE, Enseignant, Classe, Salle];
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

  // Semestre commencé : publié. Semestre à venir : encore au brouillon, à publier par la Direction.
  const statutPour = (semestre: Semestre) => (semestre.dateDebut <= aujourdhui ? "publie" : "brouillon");
  const creneaux: EmploiDuTemps[] = [];
  for (const semestre of [s1, s2]) {
    for (const [jour, [heureDebut, heureFin], u, ens, cls, sal] of grille) {
      const edt: EmploiDuTemps = {
        id: nouvelId("edt"),
        jour,
        heureDebut,
        heureFin,
        statut: statutPour(semestre),
        ueId: u.id,
        enseignantId: ens.id,
        classeId: cls.id,
        salleId: sal.id,
        semestreId: semestre.id,
      };
      base.emploisDuTemps.push(edt);
      creneaux.push(edt);
    }
  }
  for (const edt of creneaux) if (edt.statut === "publie") genererSeances(base, edt);

  // ---- Historique : séances passées effectuées, présences et fiches ----
  const decrocheurs = new Set([itoua.id]);
  const passees = base.seances.filter((s) => s.date < aujourdhui).sort((a, b) => (a.date + a.heureDebut).localeCompare(b.date + b.heureDebut));

  const annulee = passees.find((s) => creneauDe(base, s).ueId === rt220.id && s.date >= ajouterJours(s1.dateDebut, 7));
  if (annulee) annulee.statut = "annulee";
  const remplacee = passees.find((s) => creneauDe(base, s).ueId === gl310.id && creneauDe(base, s).classeId === l3gl.id);
  if (remplacee) remplacee.remplacantId = mabiala.id;

  const delegueDe: Record<string, string> = { [l3gl.id]: mabika.id, [m1gl.id]: obambi.id, [l2rt.id]: mavoungou.id };
  const curseurs: Record<string, number> = {};
  const feuillesDe = (ueId: string) => {
    const chapitres = base.chapitres.filter((c) => c.ueId === ueId);
    const racines = chapitres.filter((c) => !c.parentId).sort((a, b) => a.ordre - b.ordre);
    return racines.flatMap((r) => {
      const enfants = chapitres.filter((c) => c.parentId === r.id).sort((a, b) => a.ordre - b.ordre);
      return enfants.length ? enfants : [r];
    });
  };
  const nonDocumentee = passees.filter((s) => creneauDe(base, s).classeId === l2rt.id).at(-2);

  for (const seance of passees) {
    if (seance.statut === "annulee") continue;
    const edt = creneauDe(base, seance);
    const debut = dateHeure(seance.date, seance.heureDebut);
    seance.statut = "effectuee";
    seance.horodatageDemarrage = new Date(debut.getTime() + (2 + Math.floor(hasard() * 6)) * 60_000).toISOString();
    // Clôture manuelle (CU19) quelques minutes avant la fin : une clôture pile à l'heure de fin signale CU28.
    seance.horodatageCloture = new Date(dateHeure(seance.date, seance.heureFin).getTime() - (3 + Math.floor(hasard() * 10)) * 60_000).toISOString();

    for (const etudiantId of inscritsDeSeance(base, seance)) {
      const seuil = decrocheurs.has(etudiantId) ? 0.35 : 0.08;
      const absent = hasard() < seuil;
      const heure = new Date(debut.getTime() + (3 + Math.floor(hasard() * 12)) * 60_000);
      const presence: Presence = {
        id: nouvelId("pre"),
        seanceId: seance.id,
        etudiantId,
        statut: absent ? "absent" : "present",
        heureValidation: absent ? seance.heureFin : heureHM(heure),
        modeValidation: !absent && hasard() < 0.06 ? "manuel" : "automatique",
        sansTelephone: false,
        motifJustificatif: null,
        fichierJustificatif: null,
        dateValidationJustificatif: null,
        statutValidationJustificatif: null,
      };
      base.presences.push(presence);
    }

    if (seance === nonDocumentee) continue;
    const cle = `${edt.classeId}:${edt.ueId}`;
    const feuilles = feuillesDe(edt.ueId);
    const index = Math.min(Math.floor((curseurs[cle] ?? 0) / 2), feuilles.length - 1);
    curseurs[cle] = (curseurs[cle] ?? 0) + 1;
    const chapitre = feuilles[index];
    const recente = seance.date >= ajouterJours(aujourdhui, -2);
    base.fiches.push({
      id: nouvelId("fic"),
      seanceId: seance.id,
      redacteurId: delegueDe[edt.classeId],
      signataireId: enseignantDeSeance(base, seance),
      contenuTraite: chapitre ? `${chapitre.titre} : ${chapitre.objectifPedagogique.charAt(0).toLowerCase()}${chapitre.objectifPedagogique.slice(1)}. Exercices d'application en fin de séance.` : "Séance de travaux dirigés.",
      dateSaisie: seance.date,
      remarques: hasard() < 0.12 ? "Vidéoprojecteur indisponible, cours donné au tableau." : "",
      dateSignature: recente ? null : ajouterJours(seance.date, 1),
      statutSignature: recente ? "en_attente" : "signe",
      motifContestation: null,
      chapitreIds: chapitre ? [chapitre.id] : [],
    });
    const nouvelleFiche = base.fiches[base.fiches.length - 1];
    if (nouvelleFiche.statutSignature === "signe") {
      nouvelleFiche.signature = signatureDemo(nouvelleFiche.signataireId);
      nouvelleFiche.empreinteSignature = empreinteSignature(nouvelleFiche, nouvelleFiche.signature);
    }
  }

  const ficheContestee = [...base.fiches]
    .reverse()
    .find((f) => {
      const s = base.seances.find((x) => x.id === f.seanceId);
      return s && creneauDe(base, s).ueId === gl305.id && creneauDe(base, s).classeId === l3gl.id;
    });
  if (ficheContestee) {
    ficheContestee.statutSignature = "conteste";
    ficheContestee.dateSignature = null;
    ficheContestee.signature = null;
    ficheContestee.empreinteSignature = null;
    ficheContestee.motifContestation = "Le diagramme de séquence n'a été qu'introduit : merci de ne cocher que le chapitre effectivement traité.";
  }

  // ---- Justificatifs (CU4 / CU14) ----
  fs.mkdirSync(DOSSIER_JUSTIFICATIFS, { recursive: true });
  const absencesDe = (etudiantId: string) =>
    base.presences
      .filter((p) => p.etudiantId === etudiantId)
      .map((p) => ({ p, s: base.seances.find((s) => s.id === p.seanceId)! }))
      .sort((a, b) => a.s.date.localeCompare(b.s.date));

  const forcerAbsence = (etudiantId: string, rang: number) => {
    const liste = absencesDe(etudiantId);
    const cible = liste[Math.min(rang, liste.length - 1)];
    if (cible) cible.p.statut = "absent";
    return cible;
  };
  const deposer = (cible: { p: Presence; s: { date: string } } | undefined, motif: string, lignes: string[]) => {
    if (!cible) return;
    const nomFichier = `${cible.p.id}.pdf`;
    fs.writeFileSync(path.join(DOSSIER_JUSTIFICATIFS, nomFichier), pdfTexte(lignes));
    cible.p.motifJustificatif = motif;
    cible.p.fichierJustificatif = nomFichier;
    cible.p.statutValidationJustificatif = "en_attente";
  };

  if (passees.length > 0) {
    const valide = forcerAbsence(nkounkou.id, 1);
    deposer(valide, "Consultation médicale", ["Certificat médical", "Centre de santé de Bacongo, Brazzaville", "Je soussigné certifie avoir examiné Mlle Divine Nkounkou,", "dont l'état nécessitait un repos le jour de la consultation.", "Dr. P. Massengo"]);
    if (valide) {
      valide.p.statut = "absent_justifie";
      valide.p.statutValidationJustificatif = "valide";
      valide.p.dateValidationJustificatif = ajouterJours(valide.s.date, 2);
    }
    const attente = forcerAbsence(nkounkou.id, 6);
    if (attente !== valide) {
      deposer(attente, "Décès d'un proche", ["Attestation", "Mairie de Makélékélé", "Atteste que Mlle Divine Nkounkou a assisté aux obsèques", "d'un membre de sa famille à la date indiquée."]);
    }
    const refuse = absencesDe(itoua.id).find((x) => x.p.statut === "absent");
    deposer(refuse, "Panne de transport", ["Déclaration sur l'honneur", "Je déclare avoir manqué le cours pour cause de panne de bus."]);
    if (refuse) {
      refuse.p.statutValidationJustificatif = "refuse";
      refuse.p.dateValidationJustificatif = ajouterJours(refuse.s.date, 1);
    }
    const attenteRt = forcerAbsence(ondongo.id, 3);
    deposer(attenteRt, "Rendez-vous administratif", ["Convocation", "Direction départementale de la police", "Mlle Anaïs Ondongo est convoquée pour l'établissement", "de sa carte nationale d'identité."]);
  }

  // ---- Séance de démonstration du jour, prête à être démarrée (CU23) ----
  const semestreDuJour = [s1, s2].find((s) => s.dateDebut <= aujourdhui && aujourdhui <= s.dateFin) ?? s1;
  const creneauDemo =
    creneaux.find((e) => e.ueId === gl301.id && e.classeId === l3gl.id && e.semestreId === semestreDuJour.id) ??
    creneaux.find((e) => e.ueId === gl301.id)!;
  if (creneauDemo.statut !== "publie") creneauDemo.statut = "publie";
  const debutDemo = new Date(maintenant.getTime() - 5 * 60_000);
  debutDemo.setSeconds(0, 0);
  const finDemo = new Date(debutDemo.getTime() + 2 * 60 * 60_000);
  const memeJour = dateISO(finDemo) === aujourdhui;
  base.seances.push({
    id: nouvelId("sea"),
    emploiDuTempsId: creneauDemo.id,
    date: aujourdhui,
    heureDebut: dateISO(debutDemo) === aujourdhui ? heureHM(debutDemo) : "00:00",
    heureFin: memeJour ? heureHM(finDemo) : "23:59",
    statut: "prevue",
    horodatageDemarrage: null,
    horodatageCloture: null,
    codeQRCourant: null,
    qrGenereA: null,
    remplacantId: null,
    salleId: null,
    reportDeId: null,
  });

  return base;
}
