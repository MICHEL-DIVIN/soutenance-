import { INestApplication } from "@nestjs/common";
import { getDataSourceToken } from "@nestjs/typeorm";
import request from "supertest";
import type { DataSource, Repository } from "typeorm";
import { creerAppDeTest } from "./utils/creer-app.js";
import { PersonnelAdministratifEntity } from "../src/identity/entities/personnel-administratif.entity.js";
import { UtilisateurEntity } from "../src/identity/entities/utilisateur.entity.js";
import { DepartementEntity } from "../src/planification/entities/departement.entity.js";
import { UeEntity } from "../src/planification/entities/ue.entity.js";
import { ChapitreEntity } from "../src/planification/entities/chapitre.entity.js";
import { hacherMotDePasse } from "../src/auth/securite.js";
import { genererId } from "../src/common/util/id-generator.js";
import { numeroTest } from "./utils/numeros.js";

describe("Structure académique (e2e)", () => {
  let app: INestApplication;
  let dataSource: DataSource;
  let utilisateurs: Repository<UtilisateurEntity>;
  let departements: Repository<DepartementEntity>;
  let ues: Repository<UeEntity>;
  let chapitres: Repository<ChapitreEntity>;
  const idsUtilisateurs: string[] = [];
  const idsDepartements: string[] = [];
  const idsUes: string[] = [];
  const idsChapitres: string[] = [];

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
    departements = dataSource.getRepository(DepartementEntity);
    ues = dataSource.getRepository(UeEntity);
    chapitres = dataSource.getRepository(ChapitreEntity);
  });

  afterAll(async () => {
    // Ordre important : enfants avant parents, pour ne pas heurter les contraintes FK RESTRICT/CASCADE.
    if (idsChapitres.length > 0) await chapitres.delete(idsChapitres);
    if (idsUes.length > 0) await ues.delete(idsUes);
    if (idsDepartements.length > 0) await departements.delete(idsDepartements);
    if (idsUtilisateurs.length > 0) await utilisateurs.delete(idsUtilisateurs);
    await app.close();
  });

  it("GET /referentiel est accessible à tout utilisateur authentifié", async () => {
    const cookie = await creerScolarite();
    const r = await request(app.getHttpServer()).get("/referentiel").set("Cookie", cookie).expect(200);
    expect(r.body).toHaveProperty("departements");
    expect(r.body).toHaveProperty("aujourdhui");
  });

  it("refuse la création d'un département à un rôle qui n'est pas direction", async () => {
    const cookie = await creerScolarite();
    await request(app.getHttpServer()).post("/departements").set("Cookie", cookie).send({ nom: "Informatique", code: `E2E-${Date.now()}` }).expect(403);
  });

  it("crée, modifie, puis bloque la suppression d'un département encore référencé, avant de le libérer", async () => {
    const cookie = await creerDirection();
    const code = `E2E-${Date.now()}`;

    const creation = await request(app.getHttpServer()).post("/departements").set("Cookie", cookie).send({ nom: "Informatique", code }).expect(201);
    const departementId = creation.body.id as string;
    idsDepartements.push(departementId);

    await request(app.getHttpServer()).patch(`/departements/${departementId}`).set("Cookie", cookie).send({ nom: "Génie Logiciel" }).expect(200);
    const relu = await departements.findOneOrFail({ where: { id: departementId } });
    expect(relu.nom).toBe("Génie Logiciel");

    const classe = await request(app.getHttpServer())
      .post("/classes")
      .set("Cookie", cookie)
      .send({ codeMatricule: "LC", nom: "L3 GL", filiere: "Génie Logiciel", niveau: "L3", departementId })
      .expect(201);

    // Contrainte FK : le département est encore référencé par une classe.
    const echec = await request(app.getHttpServer()).delete(`/departements/${departementId}`).set("Cookie", cookie).expect(409);
    expect(echec.body.code).toBe("CONFLIT");

    await request(app.getHttpServer()).delete(`/classes/${classe.body.id}`).set("Cookie", cookie).expect(204);
    await request(app.getHttpServer()).delete(`/departements/${departementId}`).set("Cookie", cookie).expect(204);
    idsDepartements.pop(); // déjà supprimé, ne pas retenter dans afterAll
  });

  it("crée une UE puis un chapitre, et réordonne le chapitre (CU8/CU33)", async () => {
    const cookie = await creerDirection();
    const departement = await request(app.getHttpServer()).post("/departements").set("Cookie", cookie).send({ nom: "Réseaux", code: `E2E-${Date.now()}` }).expect(201);
    idsDepartements.push(departement.body.id);

    const ue = await request(app.getHttpServer())
      .post("/ues")
      .set("Cookie", cookie)
      .send({ nom: "Réseaux avancés", code: `RES-${Date.now()}`, volumeHoraire: 40, semestreLmd: 5, departementId: departement.body.id })
      .expect(201);
    idsUes.push(ue.body.id);

    const chapitre = await request(app.getHttpServer())
      .post("/chapitres")
      .set("Cookie", cookie)
      .send({ ueId: ue.body.id, titre: "Introduction", objectifPedagogique: "Comprendre le modèle OSI", ordre: 0 })
      .expect(201);
    idsChapitres.push(chapitre.body.id);

    const deplace = await request(app.getHttpServer()).post(`/chapitres/${chapitre.body.id}/deplacement`).set("Cookie", cookie).send({ ordre: 3 }).expect(200);
    expect(deplace.body.ordre).toBe(3);
  });
});
