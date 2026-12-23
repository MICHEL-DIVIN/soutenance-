import { INestApplication } from "@nestjs/common";
import { getDataSourceToken } from "@nestjs/typeorm";
import request from "supertest";
import type { DataSource, Repository } from "typeorm";
import { connexionScolarite } from "./utils/scolarite.js";
import { creerAppDeTest } from "./utils/creer-app.js";
import { PersonnelAdministratifEntity } from "../src/identity/entities/personnel-administratif.entity.js";
import { UtilisateurEntity } from "../src/identity/entities/utilisateur.entity.js";
import { EtudiantEntity } from "../src/identity/entities/etudiant.entity.js";
import { ParentEntity } from "../src/identity/entities/parent.entity.js";
import { ClasseEntity } from "../src/planification/entities/classe.entity.js";
import { AnneeAcademiqueEntity } from "../src/planification/entities/annee-academique.entity.js";
import { hacherMotDePasse } from "../src/auth/securite.js";
import { genererId } from "../src/common/util/id-generator.js";
import { numeroTest } from "./utils/numeros.js";

function formatDate(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
function ajouterJours(base: Date, n: number): Date {
  const d = new Date(base);
  d.setDate(d.getDate() + n);
  return d;
}
const AUJOURDHUI = new Date();
const DEBUT_ANNEE = formatDate(ajouterJours(AUJOURDHUI, -30));
const FIN_ANNEE = formatDate(ajouterJours(AUJOURDHUI, 300));

/** Compte étudiant, parents et CU16 - le sous-ensemble construit pour compléter le module
 * Dossier (`InscriptionsController`/`BureauxController` sont déjà couverts ailleurs). */
describe("Étudiants - dossier (e2e)", () => {
  let app: INestApplication;

  // Classes et salles : créées par la division de la scolarité et des examens (RG14).
  let cookieSco: string | undefined;
  const sco = async () => (cookieSco ??= await connexionScolarite(app));
  let dataSource: DataSource;
  let utilisateurs: Repository<UtilisateurEntity>;
  let etudiants: Repository<EtudiantEntity>;
  let parents: Repository<ParentEntity>;
  let classes: Repository<ClasseEntity>;
  let annees: Repository<AnneeAcademiqueEntity>;
  const idsUtilisateurs: string[] = [];
  const idsEtudiants: string[] = [];
  const idsParents: string[] = [];
  const structure: { cycleId?: string; filiereId?: string; parcoursId?: string; salleId?: string } = {};
  let classeId: string;
  let anneeId: string;
  let cookieScolarite: string;

  async function creerCompte(fonction: "Direction" | "Gestionnaire de scolarité"): Promise<string> {
    const p = utilisateurs.manager.create(PersonnelAdministratifEntity, {
      id: genererId("usr"),
      identifiant: `e2e_etu_${fonction === "Direction" ? "dir" : "scol"}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      nom: "Test",
      prenom: fonction,
      contact: numeroTest(),
      fonction,
      statutCompte: "actif",
      motDePasseHash: await hacherMotDePasse("Azerty12"),
    });
    await utilisateurs.manager.save(p);
    idsUtilisateurs.push(p.id);
    const r = await request(app.getHttpServer()).post("/auth/connexion").send({ identifiant: p.identifiant, motDePasse: "Azerty12" }).expect(200);
    const cookie = r.headers["set-cookie"];
    return (Array.isArray(cookie) ? cookie[0] : cookie) as string;
  }

  beforeAll(async () => {
    app = await creerAppDeTest();
    dataSource = app.get<DataSource>(getDataSourceToken());
    utilisateurs = dataSource.getRepository(UtilisateurEntity);
    etudiants = dataSource.getRepository(EtudiantEntity);
    parents = dataSource.getRepository(ParentEntity);
    classes = dataSource.getRepository(ClasseEntity);
    annees = dataSource.getRepository(AnneeAcademiqueEntity);

    const cookieDirection = await creerCompte("Direction");
    // Structure LMD (division des affaires pédagogiques) : cycle, filière, parcours qui couvre la Licence 1.
    const marque = Date.now();
    structure.cycleId = (await request(app.getHttpServer()).post("/cycles").set("Cookie", cookieDirection).send({ nom: `E2E-ETU cycle ${marque}`, code: `E2E-ETU-C-${marque}`, nbAnnees: 3 }).expect(201)).body.id;
    structure.filiereId = (await request(app.getHttpServer()).post("/filieres").set("Cookie", cookieDirection)
      .send({ nom: `E2E-ETU filière ${marque}`, code: `E2E-ETU-${marque}` }).expect(201)).body.id;
    structure.parcoursId = (await request(app.getHttpServer()).post("/parcours").set("Cookie", cookieDirection)
      .send({ nom: "Tronc commun", code: `E2E-ETU-P-${marque}`, troncCommun: true, filiereId: structure.filiereId, cycleId: structure.cycleId }).expect(201)).body.id;
    structure.salleId = (await request(app.getHttpServer()).post("/salles").set("Cookie", await sco()).send({ nom: `E2E-ETU salle ${marque}`, capacite: 30 }).expect(201)).body.id;
    const classe = await request(app.getHttpServer())
      .post("/classes")
      .set("Cookie", await sco())
      .send({ codeMatricule: "LC", nom: "L1 Test", filiereId: structure.filiereId, cycleId: structure.cycleId, parcoursId: structure.parcoursId, niveauId: "niv_L1" })
      .expect(201);
    classeId = classe.body.id;
    const annee = await request(app.getHttpServer())
      .post("/annees")
      .set("Cookie", cookieDirection)
      .send({ libelle: `E2E-${Date.now()}`, dateDebut: DEBUT_ANNEE, dateFin: FIN_ANNEE })
      .expect(201);
    anneeId = annee.body.id;
    // La classe est ouverte pour l'année (classe de l'année, dans sa salle) : c'est elle que porte l'inscription.
    await request(app.getHttpServer()).post("/classes-annees").set("Cookie", await sco()).send({ classeId, anneeId, salleId: structure.salleId }).expect(201);

    cookieScolarite = await creerCompte("Gestionnaire de scolarité");
  });

  afterAll(async () => {
    if (idsEtudiants.length > 0) {
      await dataSource.query('DELETE FROM "inscriptions" WHERE "etudiantId" = ANY($1)', [idsEtudiants]);
      await dataSource.query('DELETE FROM "parents_etudiants" WHERE "etudiant_id" = ANY($1)', [idsEtudiants]);
      await etudiants.delete(idsEtudiants);
    }
    if (idsParents.length > 0) await parents.delete(idsParents);
    if (classeId) await dataSource.query('DELETE FROM "classes_annees" WHERE "classeId" = $1', [classeId]);
    if (anneeId) await annees.delete({ id: anneeId });
    if (classeId) await classes.delete({ id: classeId });
    if (structure.salleId) await dataSource.query('DELETE FROM "salles" WHERE "id" = $1', [structure.salleId]);
    if (structure.parcoursId) await dataSource.query('DELETE FROM "semestres" WHERE "parcoursId" = $1', [structure.parcoursId]);
    if (structure.parcoursId) await dataSource.query('DELETE FROM "parcours" WHERE "id" = $1', [structure.parcoursId]);
    if (structure.filiereId) await dataSource.query('DELETE FROM "filieres" WHERE "id" = $1', [structure.filiereId]);
    if (structure.cycleId) await dataSource.query('DELETE FROM "cycles" WHERE "id" = $1', [structure.cycleId]);
    if (idsUtilisateurs.length > 0) await utilisateurs.delete(idsUtilisateurs);
    await app.close();
  });

  it("refuse à un rôle autre que scolarité", async () => {
    const cookie = await creerCompte("Direction");
    await request(app.getHttpServer()).get("/etudiants").set("Cookie", cookie).expect(403);
  });

  // Matricule de la liste de la Scolarité : obligatoire, l'application n'en attribue jamais.
  const matricule = `LIC-E${Date.now().toString().slice(-6)}-MT-01-26`;

  it("Inscrit un nouvel étudiant avec le matricule de la liste et notifie ses parents", async () => {
    const r = await request(app.getHttpServer())
      .post("/etudiants")
      .set("Cookie", cookieScolarite)
      .send({
        nom: "Moukala",
        prenom: "Test",
        dateNaissance: "2003-05-12",
        matricule,
        contact: `+24206${Date.now().toString().slice(-7)}`,
        classeId,
        dateInscription: formatDate(AUJOURDHUI),
        parents: [{ nom: "Moukala", prenom: "Parent", contact: `+24205${Date.now().toString().slice(-7)}`, lienFiliation: "Mère" }],
      })
      .expect(201);

    expect(r.body.etudiant.matricule).toBe(matricule);
    expect(r.body.etudiant.statutCompte).toBe("en_attente_activation");
    expect(r.body.etudiant.inscription.classe).toBe("L1 Test");
    expect(r.body.etudiant.parents).toHaveLength(1);
    expect(r.body.sms.statut).toBe("non_configure"); // aucune passerelle SMS configurée dans l'environnement de test
    idsEtudiants.push(r.body.etudiant.id);
    idsParents.push(...r.body.etudiant.parents.map((p: { id: string }) => p.id));
  });

  it("refuse un numéro de téléphone déjà associé à un compte", async () => {
    const contactExistant = (await etudiants.findOneOrFail({ where: { id: idsEtudiants[0] } })).contact;
    await request(app.getHttpServer())
      .post("/etudiants")
      .set("Cookie", cookieScolarite)
      .send({ nom: "Autre", prenom: "Étudiant", dateNaissance: "2003-01-01", matricule: matricule.replace("-01-", "-02-"), contact: contactExistant, classeId, dateInscription: formatDate(AUJOURDHUI) })
      .expect(409);
  });

  it("liste les étudiants (filtre par recherche et par classe) puis ouvre le dossier détaillé", async () => {
    const liste = await request(app.getHttpServer()).get("/etudiants?q=Moukala").set("Cookie", cookieScolarite).expect(200);
    expect(liste.body.some((e: { id: string }) => e.id === idsEtudiants[0])).toBe(true);

    const parClasse = await request(app.getHttpServer()).get(`/etudiants?classeId=${classeId}`).set("Cookie", cookieScolarite).expect(200);
    expect(parClasse.body.some((e: { id: string }) => e.id === idsEtudiants[0])).toBe(true);

    const dossier = await request(app.getHttpServer()).get(`/etudiants/${idsEtudiants[0]}`).set("Cookie", cookieScolarite).expect(200);
    expect(dossier.body.inscriptions).toHaveLength(1);
    expect(dossier.body.inscriptions[0].classe).toBe("L1 Test");
    expect(dossier.body.mandats).toEqual([]);
  });

  it("ajoute un second parent à un étudiant déjà inscrit", async () => {
    const contact = `+24204${Date.now().toString().slice(-7)}`;
    const r = await request(app.getHttpServer())
      .post(`/etudiants/${idsEtudiants[0]}/parents`)
      .set("Cookie", cookieScolarite)
      .send({ nom: "Nzila", prenom: "Père", contact, lienFiliation: "Père" })
      .expect(201);
    expect(r.body.parents).toHaveLength(2);
    idsParents.push(...(await parents.find({ where: { contact } })).map((p) => p.id));
  });

  it("CU16 : le dossier d'assiduité est vide en l'absence de toute présence", async () => {
    const r = await request(app.getHttpServer()).get(`/etudiants/${idsEtudiants[0]}/assiduite`).set("Cookie", cookieScolarite).expect(200);
    expect(r.body.totaux).toEqual({ seances: 0, presents: 0, absents: 0, justifiees: 0, enAttente: 0, taux: 100 });
    expect(r.body.lignes).toEqual([]);
  });
});
