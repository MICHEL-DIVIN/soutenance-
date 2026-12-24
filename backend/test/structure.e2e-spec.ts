import { INestApplication } from "@nestjs/common";
import { getDataSourceToken } from "@nestjs/typeorm";
import request from "supertest";
import type { DataSource, Repository } from "typeorm";
import { connexionScolarite } from "./utils/scolarite.js";
import { creerAppDeTest } from "./utils/creer-app.js";
import { PersonnelAdministratifEntity } from "../src/identity/entities/personnel-administratif.entity.js";
import { UtilisateurEntity } from "../src/identity/entities/utilisateur.entity.js";
import { hacherMotDePasse } from "../src/auth/securite.js";
import { genererId } from "../src/common/util/id-generator.js";
import { numeroTest } from "./utils/numeros.js";
import { creerStructureLmd, semestreDuParcours, supprimerStructureLmd, type StructureLmd } from "./utils/structure-lmd.js";

describe("Structure académique (e2e)", () => {
  let app: INestApplication;

  // Classes et salles : créées par la division de la scolarité et des examens (RG14).
  let cookieSco: string | undefined;
  const sco = async () => (cookieSco ??= await connexionScolarite(app));
  let dataSource: DataSource;
  let utilisateurs: Repository<UtilisateurEntity>;
  const idsUtilisateurs: string[] = [];
  const structures: StructureLmd[] = [];
  const sallesCreees: string[] = [];
  const http = () => request(app.getHttpServer());
  // Un semestre de Licence 2 (S3), dans une année propre à chaque test (les années ne se chevauchent jamais).
  const premiereAnnee = 2100 + (Date.now() % 40) * 20;
  let decalageAnnees = 0;
  const anneeLibre = () => {
    const debut = premiereAnnee + decalageAnnees++;
    return { dateDebut: `${debut}-10-01`, dateFin: `${debut + 1}-07-31` };
  };

  async function creerDirection(): Promise<string> {
    const p = utilisateurs.manager.create(PersonnelAdministratifEntity, {
      id: genererId("usr"),
      identifiant: `e2e_direction_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      nom: "Test",
      prenom: "Direction",
      contact: numeroTest(),
      fonction: "Direction",
      statutCompte: "actif",
      motDePasseHash: await hacherMotDePasse("Azerty12"),
    });
    await utilisateurs.manager.save(p);
    idsUtilisateurs.push(p.id);
    const r = await request(app.getHttpServer()).post("/auth/connexion").send({ identifiant: p.identifiant, motDePasse: "Azerty12" }).expect(200);
    const cookie = r.headers["set-cookie"];
    return (Array.isArray(cookie) ? cookie[0] : cookie) as string;
  }

  async function creerScolarite(): Promise<string> {
    const p = utilisateurs.manager.create(PersonnelAdministratifEntity, {
      id: genererId("usr"),
      identifiant: `e2e_scolarite_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      nom: "Test",
      prenom: "Scolarité",
      contact: numeroTest(),
      fonction: "Gestionnaire de scolarité",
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
  });

  afterAll(async () => {
    // Ordre important : enfants avant parents, pour ne pas heurter les contraintes FK RESTRICT.
    for (const s of structures) {
      await dataSource.query('DELETE FROM "ues" WHERE "uniteId" IN (SELECT "id" FROM "unites_enseignement" WHERE "filiereId" = $1)', [s.filiereId]);
      await dataSource.query('DELETE FROM "classes_annees" WHERE "classeId" IN (SELECT "id" FROM "classes" WHERE "filiereId" = $1)', [s.filiereId]);
      await dataSource.query('DELETE FROM "classes" WHERE "filiereId" = $1', [s.filiereId]);
      await supprimerStructureLmd(dataSource, s);
    }
    if (sallesCreees.length > 0) await dataSource.query('DELETE FROM "salles" WHERE "id" = ANY($1)', [sallesCreees]);
    if (idsUtilisateurs.length > 0) await utilisateurs.delete(idsUtilisateurs);
    await app.close();
  });

  async function structureL2(cookie: string): Promise<StructureLmd> {
    const s = await creerStructureLmd(app, cookie, { niveauId: "niv_L2", semestreId: "sem_S3", ...anneeLibre() });
    structures.push(s);
    return s;
  }

  it("GET /referentiel est accessible à tout utilisateur authentifié, au format du modèle v7", async () => {
    const cookie = await creerScolarite();
    const r = await http().get("/referentiel").set("Cookie", cookie).expect(200);
    for (const cle of ["cycles", "filieres", "parcours", "niveaux", "semestres", "annees", "unites", "unitesAnnees", "ues", "classes", "classesAnnees", "salles", "aujourdhui"]) {
      expect(r.body).toHaveProperty(cle);
    }
    expect(r.body).not.toHaveProperty("departements");
    expect(r.body.niveaux.map((n: { id: string }) => n.id)).toEqual(["niv_L1", "niv_L2", "niv_L3", "niv_M1", "niv_M2"]);
    // Le semestre du catalogue porte sa filière, son cycle, son niveau et (facultatif) son parcours.
    const s = await structureL2(await creerDirection());
    const ref = (await http().get("/referentiel").set("Cookie", cookie).expect(200)).body;
    const siens = ref.semestres
      .filter((x: { parcoursId: string | null }) => x.parcoursId === s.parcoursId)
      .sort((a: { numero: number }, b: { numero: number }) => a.numero - b.numero);
    expect(siens).toEqual([
      expect.objectContaining({ numero: 3, type: "impair", niveauId: "niv_L2", filiereId: s.filiereId, cycleId: s.cycleId, parcoursId: s.parcoursId }),
      expect.objectContaining({ numero: 4, type: "pair", niveauId: "niv_L2", filiereId: s.filiereId, cycleId: s.cycleId, parcoursId: s.parcoursId }),
    ]);
    // L'UE ouverte pour l'année figure dans les UE de l'année.
    expect(ref.unitesAnnees).toEqual(expect.arrayContaining([expect.objectContaining({ uniteId: s.uniteId, anneeId: s.anneeId })]));
  });

  it("refuse la création d'un cycle à un rôle qui n'est pas direction", async () => {
    const cookie = await creerScolarite();
    await http().post("/cycles").set("Cookie", cookie).send({ nom: `Licence ${Date.now()}`, code: `L${Date.now()}`, nbAnnees: 3 }).expect(403);
  });

  it("cycle, filière, parcours, semestre : un parent encore référencé ne se supprime pas, codes et libellés uniques", async () => {
    const direction = await creerDirection();
    const s = await structureL2(direction);
    // Les semestres et l'UE référencent le cycle et la filière.
    expect((await http().delete(`/cycles/${s.cycleId}`).set("Cookie", direction).expect(409)).body.code).toBe("CONFLIT");
    await http().delete(`/filieres/${s.filiereId}`).set("Cookie", direction).expect(409);
    // Unicités : code de filière (casse ignorée), nom et code de parcours.
    const ref = (await http().get("/referentiel").set("Cookie", direction).expect(200)).body;
    const codeFiliere = ref.filieres.find((f: { id: string }) => f.id === s.filiereId).code as string;
    const codeParcours = ref.parcours.find((p: { id: string }) => p.id === s.parcoursId).code as string;
    await http().post("/filieres").set("Cookie", direction).send({ nom: `Autre ${Date.now()}`, code: codeFiliere.toLowerCase() }).expect(409);
    await http().post("/parcours").set("Cookie", direction).send({ nom: " génie LOGICIEL ", code: `X${Date.now()}`, filiereId: s.filiereId }).expect(409);
    await http().post("/parcours").set("Cookie", direction).send({ nom: `Autre ${Date.now()}`, code: codeParcours, filiereId: s.filiereId }).expect(409);
    await http().post("/parcours").set("Cookie", direction).send({ nom: "Sans code", filiereId: s.filiereId }).expect(400);
    // Un semestre appartient au niveau de son numéro, une seule fois par filière et parcours.
    const sem = { filiereId: s.filiereId, cycleId: s.cycleId, parcoursId: s.parcoursId };
    expect((await http().post("/semestres").set("Cookie", direction).send({ ...sem, niveauId: "niv_L2", numero: 5 }).expect(400)).body.erreur).toContain("n'est pas un semestre de la");
    await http().post("/semestres").set("Cookie", direction).send({ ...sem, niveauId: "niv_L2", numero: 3 }).expect(409);
    await http().post("/semestres").set("Cookie", direction).send({ ...sem, niveauId: "niv_D1", numero: 3 }).expect(404);
    const s1 = await http().post("/semestres").set("Cookie", direction).send({ ...sem, niveauId: "niv_L1", numero: 1 }).expect(201);
    expect(s1.body).toMatchObject({ numero: 1, type: "impair", niveauId: "niv_L1", parcoursId: s.parcoursId });
    // Le semestre S3 porte une UE : il ne se supprime pas ; S1 est libre.
    await http().delete(`/semestres/${s.semestreId}`).set("Cookie", direction).expect(409);
    await http().delete(`/semestres/${s1.body.id}`).set("Cookie", direction).expect(204);
  });

  it("RG14 : seule la division de la scolarité gère les classes, leurs ouvertures annuelles et les salles ; chaque action est journalisée", async () => {
    const direction = await creerDirection();
    const scolarite = await sco();
    const s = await structureL2(direction);
    const nomClasse = `L2 RG14 ${Date.now()}`;
    await http().post("/salles").set("Cookie", direction).send({ nom: `S RG14 ${Date.now()}`, capacite: 30 }).expect(403);
    const salleId = (await http().post("/salles").set("Cookie", scolarite).send({ nom: `S RG14 ${Date.now()}`, capacite: 30 }).expect(201)).body.id as string;
    sallesCreees.push(salleId);
    const classe = { codeMatricule: "LC", nom: nomClasse, filiereId: s.filiereId, cycleId: s.cycleId, parcoursId: s.parcoursId, niveauId: "niv_L2" };
    await http().post("/classes").set("Cookie", direction).send(classe).expect(403);
    // La salle ne fait plus partie de la classe du catalogue : elle se choisit à l'ouverture pour l'année.
    await http().post("/classes").set("Cookie", scolarite).send({ ...classe, salleId }).expect(400);
    const c = await http().post("/classes").set("Cookie", scolarite).send(classe).expect(201);
    expect(c.body).toMatchObject({ parcoursId: s.parcoursId, niveauId: "niv_L2", filiereId: s.filiereId, libelleNiveau: "Licence 2" });
    await http().patch(`/classes/${c.body.id}`).set("Cookie", direction).send({ codeMatricule: "RT" }).expect(403);
    await http().patch(`/classes/${c.body.id}`).set("Cookie", scolarite).send({ codeMatricule: "RT" }).expect(200);
    // Ouverture pour l'année, dans la salle ; une seule ouverture par classe et par année.
    await http().post("/classes-annees").set("Cookie", direction).send({ classeId: c.body.id, anneeId: s.anneeId, salleId }).expect(403);
    const ouverte = await http().post("/classes-annees").set("Cookie", scolarite).send({ classeId: c.body.id, anneeId: s.anneeId, salleId }).expect(201);
    expect(ouverte.body).toMatchObject({ classeId: c.body.id, anneeId: s.anneeId, salleId, libelle: nomClasse });
    await http().post("/classes-annees").set("Cookie", scolarite).send({ classeId: c.body.id, anneeId: s.anneeId }).expect(409);
    // La division des affaires pédagogiques consulte les classes et leurs ouvertures pour l'emploi du temps.
    const ref = await http().get("/referentiel").set("Cookie", direction).expect(200);
    expect(ref.body.classes.map((x: { id: string }) => x.id)).toContain(c.body.id);
    expect(ref.body.classesAnnees.map((x: { id: string }) => x.id)).toContain(ouverte.body.id);
    // Une classe ouverte pour une année ne se supprime pas.
    await http().delete(`/classes/${c.body.id}`).set("Cookie", scolarite).expect(409);
    await http().delete(`/classes-annees/${ouverte.body.id}`).set("Cookie", scolarite).expect(204);
    await http().delete(`/classes/${c.body.id}`).set("Cookie", scolarite).expect(204);
    // Comparé sans l'ordre : l'horloge de la base de test (conteneur Docker) peut se recaler en arrière sur celle de
    // l'hôte. L'ouverture pour l'année se journalise sous le libellé de la classe suivi de l'année (« L2 GL 2025-2026 »).
    const traces = await dataSource.query(`SELECT "action", "cible" FROM "journal_actions" WHERE "cible" = $1 OR "cible" LIKE $1 || ' %'`, [nomClasse]);
    expect(traces.map((t: { action: string }) => t.action).sort()).toEqual(["classe_ajoutee", "classe_ajoutee", "classe_modifiee", "classe_supprimee", "classe_supprimee"]);
  });

  it("RG3 : une UE est rattachée à un seul semestre, ouvert dans l'année pour s'y ouvrir ; elle regroupe des ECUE ; les ajouts sont journalisés", async () => {
    const direction = await creerDirection();
    const s = await structureL2(direction);
    const nomUe = `Programmation ${Date.now()}`;
    const corps = { nom: nomUe, code: `PRG${Date.now()}`, semestreId: s.semestreId, anneeId: s.anneeId, nbCredits: 6 };
    await http().post("/unites").set("Cookie", await sco()).send(corps).expect(403);
    await http().post("/unites").set("Cookie", direction).send({ ...corps, semestreId: undefined }).expect(400);
    // Le semestre d'un parcours n'accueille pas une UE d'un autre parcours ; S4 n'est pas encore ouvert dans l'année.
    const autre = await structureL2(direction);
    await http().post("/unites").set("Cookie", direction).send({ ...corps, parcoursId: autre.parcoursId }).expect(400);
    const s4 = await semestreDuParcours(app, direction, s.parcoursId, 4);
    expect((await http().post("/unites").set("Cookie", direction).send({ ...corps, semestreId: s4 }).expect(400)).body.erreur).toContain("pas encore ouvert");
    const ue = await http().post("/unites").set("Cookie", direction).send(corps).expect(201);
    // Filière, cycle et niveau de l'UE viennent de son semestre.
    expect(ue.body).toMatchObject({ semestreId: s.semestreId, parcoursId: s.parcoursId, filiereId: s.filiereId, cycleId: s.cycleId, niveauId: "niv_L2", nbCredits: 6, anneeIds: [s.anneeId] });
    // Code unique ; nom unique dans le semestre.
    await http().post("/unites").set("Cookie", direction).send({ ...corps, nom: `Autre ${Date.now()}` }).expect(409);
    await http().post("/unites").set("Cookie", direction).send({ ...corps, code: `AUT${Date.now()}`, nom: ` ${nomUe.toUpperCase()} ` }).expect(409);

    await http().post("/ues").set("Cookie", direction).send({ nom: `ECUE orphelin ${Date.now()}`, code: "ORPH", volumeHoraire: 20, uniteId: "uni_inconnue" }).expect(404);
    await http().post("/ues").set("Cookie", direction).send({ nom: `ECUE sans UE ${Date.now()}`, code: "SANS", volumeHoraire: 20 }).expect(400);
    // Les crédits des ECUE ne dépassent pas ceux de l'UE.
    await http().post("/ues").set("Cookie", direction).send({ nom: "Trop de crédits", code: "TROP", volumeHoraire: 30, nbCredits: 7, uniteId: ue.body.id }).expect(400);
    const ecue = await http().post("/ues").set("Cookie", direction).send({ nom: "Algorithmique", code: "ALGO", volumeHoraire: 30, nbCredits: 4, coef: 2, uniteId: ue.body.id }).expect(201);
    expect(ecue.body).toMatchObject({ uniteId: ue.body.id, nbCredits: 4, coef: 2 });
    // Code et nom uniques dans l'UE.
    await http().post("/ues").set("Cookie", direction).send({ nom: "algorithmique", code: "ALG2", volumeHoraire: 30, uniteId: ue.body.id }).expect(409);
    await http().post("/ues").set("Cookie", direction).send({ nom: "Structures de données", code: "algo", volumeHoraire: 30, uniteId: ue.body.id }).expect(409);

    const ref = await http().get("/referentiel").set("Cookie", direction).expect(200);
    expect(ref.body.unites.find((x: { id: string }) => x.id === ue.body.id)).toMatchObject({ creditsDisponibles: 2 });
    const refus = await http().delete(`/unites/${ue.body.id}`).set("Cookie", direction).expect(409);
    expect(refus.body.erreur).toContain("regroupe encore des ECUE");
    // Le semestre de l'année porte une UE ouverte : il ne se retire pas.
    await http().delete(`/semestres-annees/${s.semestreAnneeId}`).set("Cookie", direction).expect(409);
    await http().delete(`/ues/${ecue.body.id}`).set("Cookie", direction).expect(204);
    await http().delete(`/unites/${ue.body.id}`).set("Cookie", direction).expect(204);
    // Sans l'ordre, pour la même raison que pour les classes (horloge de la base de test).
    const traces = await dataSource.query(`SELECT "action" FROM "journal_actions" WHERE "cible" = $1`, [nomUe]);
    expect(traces.map((t: { action: string }) => t.action).sort()).toEqual(["ue_ajoutee", "ue_supprimee"]);
  });

  it("une année porte ses semestres datés : dans ses bornes, l'impair d'un niveau avant le pair, chacun une seule fois", async () => {
    const direction = await creerDirection();
    const s = await structureL2(direction);
    const ref = (await http().get("/referentiel").set("Cookie", direction).expect(200)).body;
    const annee = ref.annees.find((a: { id: string }) => a.id === s.anneeId);
    expect(annee.semestres).toEqual([expect.objectContaining({ id: s.semestreAnneeId, semestreId: s.semestreId, numero: 3, ouvert: true })]);
    // Le parcours reçoit aussi le Master 1 (S7), dans un cycle de Master.
    const sem4 = await semestreDuParcours(app, direction, s.parcoursId, 4);
    const sem7 = (await http().post("/semestres").set("Cookie", direction).send({ filiereId: s.filiereId, cycleId: s.cycleId, niveauId: "niv_M1", parcoursId: s.parcoursId, numero: 7 }).expect(201)).body
      .id as string;
    const s3 = annee.semestres[0] as { dateDebut: string; dateFin: string };
    // S4 commence avant la fin de S3 : refusé ; S3 une seconde fois : refusé ; hors de l'année : refusé.
    await http().post(`/annees/${s.anneeId}/semestres`).set("Cookie", direction).send({ semestreId: sem4, dateDebut: s3.dateFin, dateFin: annee.dateFin }).expect(400);
    await http().post(`/annees/${s.anneeId}/semestres`).set("Cookie", direction).send({ semestreId: s.semestreId, dateDebut: s3.dateDebut, dateFin: s3.dateFin }).expect(409);
    await http().post(`/annees/${s.anneeId}/semestres`).set("Cookie", direction).send({ semestreId: sem7, dateDebut: s3.dateDebut, dateFin: `${Number(annee.dateFin.slice(0, 4)) + 1}-01-01` }).expect(400);
    // Le master (S7) se déroule en même temps que la licence : accepté.
    const s7 = await http().post(`/annees/${s.anneeId}/semestres`).set("Cookie", direction).send({ semestreId: sem7, dateDebut: s3.dateDebut, dateFin: s3.dateFin }).expect(201);
    expect(s7.body).toMatchObject({ anneeId: s.anneeId, semestreId: sem7, numero: 7 });
    await http().patch(`/semestres-annees/${s7.body.id}`).set("Cookie", direction).send({ dateFin: annee.dateFin, ouvert: false }).expect(200);
    // L'année ne peut plus se raccourcir sous ses semestres.
    await http().patch(`/annees/${s.anneeId}`).set("Cookie", direction).send({ dateFin: s3.dateDebut }).expect(400);
    await http().delete(`/semestres-annees/${s7.body.id}`).set("Cookie", direction).expect(204);
  });
});
