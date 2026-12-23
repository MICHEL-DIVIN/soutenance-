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
      await dataSource.query('DELETE FROM "ues" WHERE "uniteId" IN (SELECT "id" FROM "unites_enseignement" WHERE "anneeId" = $1)', [s.anneeId]);
      await dataSource.query('DELETE FROM "unites_enseignement" WHERE "anneeId" = $1', [s.anneeId]);
      await dataSource.query('DELETE FROM "classes" WHERE "parcoursId" = $1', [s.parcoursId]);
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

  it("GET /referentiel est accessible à tout utilisateur authentifié, au format LMD", async () => {
    const cookie = await creerScolarite();
    const r = await http().get("/referentiel").set("Cookie", cookie).expect(200);
    for (const cle of ["cycles", "filieres", "parcours", "niveaux", "semestres", "annees", "unites", "ues", "classes", "salles", "aujourdhui"]) expect(r.body).toHaveProperty(cle);
    expect(r.body).not.toHaveProperty("departements");
    expect(r.body.niveaux.map((n: { id: string }) => n.id)).toEqual(["niv_L1", "niv_L2", "niv_L3", "niv_M1", "niv_M2"]);
    // Les semestres appartiennent aux parcours : un parcours de L2 a S3 et S4, rattachés à la Licence 2.
    const s = await structureL2(await creerDirection());
    const ref = (await http().get("/referentiel").set("Cookie", cookie).expect(200)).body;
    const siens = ref.semestres.filter((x: { parcoursId: string }) => x.parcoursId === s.parcoursId);
    expect(siens).toEqual([
      expect.objectContaining({ numero: 3, type: "impair", niveauId: "niv_L2", parcoursId: s.parcoursId }),
      expect.objectContaining({ numero: 4, type: "pair", niveauId: "niv_L2", parcoursId: s.parcoursId }),
    ]);
    expect(ref.parcours.find((p: { id: string }) => p.id === s.parcoursId).niveauIds).toEqual(["niv_L2"]);
  });

  it("refuse la création d'un cycle à un rôle qui n'est pas direction", async () => {
    const cookie = await creerScolarite();
    await http().post("/cycles").set("Cookie", cookie).send({ nom: `Licence ${Date.now()}` }).expect(403);
  });

  it("cycle → filière → parcours : un parent encore référencé ne se supprime pas, un niveau occupé reste couvert", async () => {
    const direction = await creerDirection();
    const s = await structureL2(direction);
    // Le cycle a une filière, la filière un parcours.
    expect((await http().delete(`/cycles/${s.cycleId}`).set("Cookie", direction).expect(409)).body.code).toBe("CONFLIT");
    await http().delete(`/filieres/${s.filiereId}`).set("Cookie", direction).expect(409);
    // Unicités : nom de filière, code de filière, nom de parcours dans la filière.
    await http().post("/filieres").set("Cookie", direction).send({ nom: `Autre ${Date.now()}`, code: (await http().get("/referentiel").set("Cookie", direction)).body.filieres.find((f: { id: string }) => f.id === s.filiereId).code.toLowerCase(), cycleId: s.cycleId }).expect(409);
    await http().post("/parcours").set("Cookie", direction).send({ nom: " génie LOGICIEL ", filiereId: s.filiereId, niveauIds: ["niv_L1"] }).expect(409);
    await http().post("/parcours").set("Cookie", direction).send({ nom: "Sans niveau", filiereId: s.filiereId, niveauIds: [] }).expect(400);
    await http().post("/parcours").set("Cookie", direction).send({ nom: "Niveau inconnu", filiereId: s.filiereId, niveauIds: ["niv_D1"] }).expect(404);

    // Le parcours couvre L2 ; il peut aussi couvrir L1, mais pas cesser de couvrir L2 tant qu'une UE de S3 y est.
    const elargi = await http().patch(`/parcours/${s.parcoursId}`).set("Cookie", direction).send({ niveauIds: ["niv_L1", "niv_L2"] }).expect(200);
    expect(elargi.body.niveauIds.sort()).toEqual(["niv_L1", "niv_L2"]);
    expect(elargi.body.semestres.map((x: { numero: number }) => x.numero)).toEqual([1, 2, 3, 4]);
    const refus = await http().patch(`/parcours/${s.parcoursId}`).set("Cookie", direction).send({ niveauIds: ["niv_L1"] }).expect(409);
    expect(refus.body.erreur).toContain("S3");
    const ref = await http().get("/referentiel").set("Cookie", direction).expect(200);
    expect(ref.body.parcours.find((p: { id: string }) => p.id === s.parcoursId).niveauIds.sort()).toEqual(["niv_L1", "niv_L2"]);
  });

  it("RG14 : seule la division de la scolarité gère les classes et les salles ; le niveau d'une classe est couvert par son parcours ; chaque action est journalisée", async () => {
    const direction = await creerDirection();
    const scolarite = await sco();
    const s = await structureL2(direction);
    const nomClasse = `L2 RG14 ${Date.now()}`;
    await http().post("/salles").set("Cookie", direction).send({ nom: `S RG14 ${Date.now()}`, capacite: 30, batiment: "A" }).expect(403);
    const salleId = (await http().post("/salles").set("Cookie", scolarite).send({ nom: `S RG14 ${Date.now()}`, capacite: 30, batiment: "A" }).expect(201)).body.id as string;
    sallesCreees.push(salleId);
    const classe = { codeMatricule: "LC", nom: nomClasse, parcoursId: s.parcoursId, niveauId: "niv_L2", salleId };
    await http().post("/classes").set("Cookie", direction).send(classe).expect(403);
    // La salle de la classe est obligatoire.
    await http().post("/classes").set("Cookie", scolarite).send({ ...classe, salleId: undefined }).expect(400);
    const horsParcours = await http().post("/classes").set("Cookie", scolarite).send({ ...classe, niveauId: "niv_M1" }).expect(400);
    expect(horsParcours.body.erreur).toContain("ne couvre pas");
    const c = await http().post("/classes").set("Cookie", scolarite).send(classe).expect(201);
    expect(c.body).toMatchObject({ parcoursId: s.parcoursId, niveauId: "niv_L2", salleId });
    await http().patch(`/classes/${c.body.id}`).set("Cookie", direction).send({ codeMatricule: "RT" }).expect(403);
    await http().patch(`/classes/${c.body.id}`).set("Cookie", scolarite).send({ codeMatricule: "RT" }).expect(200);
    await http().patch(`/classes/${c.body.id}`).set("Cookie", scolarite).send({ niveauId: "niv_L3" }).expect(400);
    // La division des affaires pédagogiques consulte les classes pour l'emploi du temps.
    const ref = await http().get("/referentiel").set("Cookie", direction).expect(200);
    expect(ref.body.classes.map((x: { id: string }) => x.id)).toContain(c.body.id);
    // Une classe de L2 garde son parcours sur ce niveau.
    await http().patch(`/parcours/${s.parcoursId}`).set("Cookie", direction).send({ niveauIds: ["niv_L3"] }).expect(409);
    await http().delete(`/classes/${c.body.id}`).set("Cookie", scolarite).expect(204);
    // Comparé sans l'ordre : l'horloge de la base de test (conteneur Docker) peut se recaler en arrière sur celle de
    // l'hôte, et deux actions rapprochées sortent alors inversées par "date" (vu une fois sur la suite complète).
    const traces = await dataSource.query(`SELECT "action", "cible" FROM "journal_actions" WHERE "cible" = $1`, [nomClasse]);
    expect(traces.map((t: { action: string }) => t.action).sort()).toEqual(["classe_ajoutee", "classe_modifiee", "classe_supprimee"]);
  });

  it("RG3 : une UE est rattachée à un seul semestre, d'un niveau couvert et ouvert dans l'année ; elle regroupe des ECUE ; les ajouts sont journalisés", async () => {
    const direction = await creerDirection();
    const s = await structureL2(direction);
    const nomUe = `Programmation ${Date.now()}`;
    const corps = { nom: nomUe, code: `PRG${Date.now()}`, parcoursId: s.parcoursId, anneeId: s.anneeId, semestreIds: [s.semestreId] };
    await http().post("/unites").set("Cookie", await sco()).send(corps).expect(403);
    await http().post("/unites").set("Cookie", direction).send({ ...corps, semestreIds: undefined }).expect(400);
    // Le semestre d'un autre parcours est refusé ; S4 est bien du parcours mais pas encore ouvert dans l'année.
    const autre = await structureL2(direction);
    expect((await http().post("/unites").set("Cookie", direction).send({ ...corps, semestreIds: [autre.semestreId] }).expect(400)).body.erreur).toContain("n'est pas un semestre du parcours");
    const s4 = await semestreDuParcours(app, direction, s.parcoursId, 4);
    expect((await http().post("/unites").set("Cookie", direction).send({ ...corps, semestreIds: [s4] }).expect(400)).body.erreur).toContain("pas encore ouvert");
    const ue = await http().post("/unites").set("Cookie", direction).send(corps).expect(201);
    expect(ue.body).toMatchObject({ parcoursId: s.parcoursId, anneeId: s.anneeId, semestreIds: [s.semestreId] });
    // Code et nom uniques dans l'année.
    await http().post("/unites").set("Cookie", direction).send({ ...corps, nom: `Autre ${Date.now()}` }).expect(409);
    await http().post("/unites").set("Cookie", direction).send({ ...corps, code: `AUT${Date.now()}`, nom: ` ${nomUe.toUpperCase()} ` }).expect(409);

    await http().post("/ues").set("Cookie", direction).send({ nom: `ECUE orphelin ${Date.now()}`, code: "ORPH", volumeHoraire: 20, uniteId: "uni_inconnue" }).expect(404);
    await http().post("/ues").set("Cookie", direction).send({ nom: `ECUE sans UE ${Date.now()}`, code: "SANS", volumeHoraire: 20 }).expect(400);
    const ecue = await http().post("/ues").set("Cookie", direction).send({ nom: "Algorithmique", code: "ALGO", volumeHoraire: 30, uniteId: ue.body.id }).expect(201);
    expect(ecue.body.uniteId).toBe(ue.body.id);
    // Code et nom uniques dans l'UE.
    await http().post("/ues").set("Cookie", direction).send({ nom: "algorithmique", code: "ALG2", volumeHoraire: 30, uniteId: ue.body.id }).expect(409);
    await http().post("/ues").set("Cookie", direction).send({ nom: "Structures de données", code: "algo", volumeHoraire: 30, uniteId: ue.body.id }).expect(409);

    const ref = await http().get("/referentiel").set("Cookie", direction).expect(200);
    expect(ref.body.unites.map((x: { id: string }) => x.id)).toContain(ue.body.id);
    const refus = await http().delete(`/unites/${ue.body.id}`).set("Cookie", direction).expect(409);
    expect(refus.body.erreur).toContain("regroupe encore des ECUE");
    // Le semestre de l'année porte une UE : il ne se retire pas.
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
    expect(annee.semestres).toEqual([expect.objectContaining({ id: s.semestreAnneeId, semestreId: s.semestreId, numero: 3, parcoursId: s.parcoursId })]);
    // Le parcours s'ouvre aussi au Master 1 : il reçoit S7 et S8.
    await http().patch(`/parcours/${s.parcoursId}`).set("Cookie", direction).send({ niveauIds: ["niv_L2", "niv_M1"] }).expect(200);
    const sem4 = await semestreDuParcours(app, direction, s.parcoursId, 4);
    const sem7 = await semestreDuParcours(app, direction, s.parcoursId, 7);
    const s3 = annee.semestres[0] as { dateDebut: string; dateFin: string };
    // S4 commence avant la fin de S3 : refusé ; S3 une seconde fois : refusé ; hors de l'année : refusé.
    await http().post(`/annees/${s.anneeId}/semestres`).set("Cookie", direction).send({ semestreId: sem4, dateDebut: s3.dateFin, dateFin: annee.dateFin }).expect(400);
    await http().post(`/annees/${s.anneeId}/semestres`).set("Cookie", direction).send({ semestreId: s.semestreId, dateDebut: s3.dateDebut, dateFin: s3.dateFin }).expect(409);
    await http().post(`/annees/${s.anneeId}/semestres`).set("Cookie", direction).send({ semestreId: sem7, dateDebut: s3.dateDebut, dateFin: `${Number(annee.dateFin.slice(0, 4)) + 1}-01-01` }).expect(400);
    // Le master (S7) se déroule en même temps que la licence : accepté.
    const s7 = await http().post(`/annees/${s.anneeId}/semestres`).set("Cookie", direction).send({ semestreId: sem7, dateDebut: s3.dateDebut, dateFin: s3.dateFin }).expect(201);
    expect(s7.body).toMatchObject({ anneeId: s.anneeId, semestreId: sem7, numero: 7, parcoursId: s.parcoursId });
    await http().patch(`/semestres-annees/${s7.body.id}`).set("Cookie", direction).send({ dateFin: annee.dateFin }).expect(200);
    // L'année ne peut plus se raccourcir sous ses semestres.
    // (S3 couvre ici toute l'année : on la fait finir le jour où S3 commence.)
    await http().patch(`/annees/${s.anneeId}`).set("Cookie", direction).send({ dateFin: s3.dateDebut }).expect(400);
    await http().delete(`/semestres-annees/${s7.body.id}`).set("Cookie", direction).expect(204);
  });
});
