import { INestApplication } from "@nestjs/common";
import { getDataSourceToken } from "@nestjs/typeorm";
import request from "supertest";
import type { DataSource, Repository } from "typeorm";
import { connexionScolarite } from "./utils/scolarite.js";
import { creerAppDeTest } from "./utils/creer-app.js";
import { PersonnelAdministratifEntity } from "../src/identity/entities/personnel-administratif.entity.js";
import { EnseignantEntity } from "../src/identity/entities/enseignant.entity.js";
import { EtudiantEntity } from "../src/identity/entities/etudiant.entity.js";
import { UtilisateurEntity } from "../src/identity/entities/utilisateur.entity.js";
import { DepartementEntity } from "../src/planification/entities/departement.entity.js";
import { SeanceEntity } from "../src/planification/entities/seance.entity.js";
import { EmploiDuTempsEntity } from "../src/planification/entities/emploi-du-temps.entity.js";
import { PresenceEntity } from "../src/pointage/entities/presence.entity.js";
import { hacherMotDePasse } from "../src/auth/securite.js";
import { genererId } from "../src/common/util/id-generator.js";
import { numeroTest } from "./utils/numeros.js";

describe("Restitution (e2e)", () => {
  let app: INestApplication;

  // Classes et salles : créées par la division de la scolarité et des examens (RG14).
  let cookieSco: string | undefined;
  const sco = async () => (cookieSco ??= await connexionScolarite(app));
  let dataSource: DataSource;
  let utilisateurs: Repository<UtilisateurEntity>;
  let departements: Repository<DepartementEntity>;

  const idsUtilisateurs: string[] = [];
  let departementId: string;
  let ueId: string;
  let chapitreId: string;
  let cookieDirection: string;
  let cookieScolarite: string;
  let cookieEnseignant: string;
  let cookieEtudiant: string;
  let enseignantId: string;
  let etudiantId: string;

  async function connexion(identifiant: string): Promise<string> {
    const r = await request(app.getHttpServer()).post("/auth/connexion").send({ identifiant, motDePasse: "Azerty12" }).expect(200);
    const cookie = r.headers["set-cookie"];
    return (Array.isArray(cookie) ? cookie[0] : cookie) as string;
  }

  async function creerPersonnel(fonction: "Direction" | "Gestionnaire de scolarité") {
    const p = utilisateurs.manager.create(PersonnelAdministratifEntity, {
      id: genererId("usr"),
      identifiant: `e2e_rs_${fonction === "Direction" ? "dir" : "scol"}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      nom: "Test",
      prenom: fonction,
      contact: numeroTest(),
      fonction,
      statutCompte: "actif",
      motDePasseHash: await hacherMotDePasse("Azerty12"),
    });
    await utilisateurs.manager.save(p);
    idsUtilisateurs.push(p.id);
    return p.identifiant;
  }

  beforeAll(async () => {
    app = await creerAppDeTest();
    dataSource = app.get<DataSource>(getDataSourceToken());
    utilisateurs = dataSource.getRepository(UtilisateurEntity);
    departements = dataSource.getRepository(DepartementEntity);

    cookieDirection = await connexion(await creerPersonnel("Direction"));
    cookieScolarite = await connexion(await creerPersonnel("Gestionnaire de scolarité"));

    const identifiantEns = `e2e_rs_ens_${Date.now()}`;
    const ens = utilisateurs.manager.create(EnseignantEntity, {
      id: genererId("usr"),
      identifiant: identifiantEns,
      nom: "Enseignant",
      prenom: "Test",
      contact: numeroTest(),
      matricule: identifiantEns,
      specialite: "Info",
      statutCompte: "actif",
      motDePasseHash: await hacherMotDePasse("Azerty12"),
    });
    await utilisateurs.manager.save(ens);
    idsUtilisateurs.push(ens.id);
    enseignantId = ens.id;
    cookieEnseignant = await connexion(identifiantEns);

    const identifiantEtu = `e2e_rs_etu_${Date.now()}`;
    const etu = utilisateurs.manager.create(EtudiantEntity, {
      id: genererId("usr"),
      identifiant: identifiantEtu,
      nom: "Etudiant",
      prenom: "Test",
      contact: numeroTest(),
      matricule: identifiantEtu,
      dateNaissance: "2003-01-01",
      statutCompte: "actif",
      motDePasseHash: await hacherMotDePasse("Azerty12"),
    });
    await utilisateurs.manager.save(etu);
    idsUtilisateurs.push(etu.id);
    etudiantId = etu.id;
    cookieEtudiant = await connexion(identifiantEtu);

    const dep = await request(app.getHttpServer()).post("/departements").set("Cookie", cookieDirection).send({ nom: "Info", code: `E2ERS-${Date.now()}` }).expect(201);
    departementId = dep.body.id;
    const classe = await request(app.getHttpServer()).post("/classes").set("Cookie", await sco()).send({ codeMatricule: "LC", nom: "L3 GL", filiere: "GL", niveau: "L3", departementId }).expect(201);
    const ue = await request(app.getHttpServer()).post("/ues").set("Cookie", cookieDirection).send({ nom: "Réseaux", code: `RESRS-${Date.now()}`, volumeHoraire: 40, semestreLmd: 5, departementId }).expect(201);
    ueId = ue.body.id;
    const chapitre = await request(app.getHttpServer())
      .post("/chapitres")
      .set("Cookie", cookieDirection)
      .send({ ueId, titre: "Introduction", objectifPedagogique: "Bases", ordre: 0 })
      .expect(201);
    chapitreId = chapitre.body.id;
    const salle = await request(app.getHttpServer()).post("/salles").set("Cookie", await sco()).send({ nom: "A101RS", capacite: 30, batiment: "A" }).expect(201);
    const annee = await request(app.getHttpServer()).post("/annees").set("Cookie", cookieDirection).send({ libelle: "Test", dateDebut: "2020-01-01", dateFin: "2030-12-31" }).expect(201);
    const semestre = await request(app.getHttpServer())
      .post("/semestres")
      .set("Cookie", cookieDirection)
      .send({ anneeId: annee.body.id, libelle: "S-test", cycle: "licence", ordre: 1, dateDebut: "2020-01-01", dateFin: "2030-12-31" })
      .expect(201);
    const creneau = await request(app.getHttpServer())
      .post("/creneaux")
      .set("Cookie", cookieDirection)
      .send({ jour: "lundi", heureDebut: "08:00", heureFin: "10:00", ueId, enseignantId, classeId: classe.body.id, salleId: salle.body.id, semestreId: semestre.body.id })
      .expect(201);

    // `calculerProgression` (CU21, CU23) ne considère que les créneaux publiés - la séance est créée directement
    // en base plus bas (peu importe la date exacte pour ce module), donc son créneau doit l'être aussi.
    await dataSource.getRepository(EmploiDuTempsEntity).update(creneau.body.id, { statut: "publie" });

    // Une séance déjà effectuée, directement en base (peu importe la date exacte pour ce module).
    const seances = dataSource.getRepository(SeanceEntity);
    const seance = await seances.save(
      seances.create({ id: genererId("sea"), emploiDuTempsId: creneau.body.id, date: "2024-01-08", heureDebut: "08:00", heureFin: "10:00", statut: "effectuee", horodatageCloture: new Date() }),
    );

    const presences = dataSource.getRepository(PresenceEntity);
    await presences.save(presences.create({ id: genererId("pre"), seanceId: seance.id, etudiantId, statut: "absent", modeValidation: "automatique", sansTelephone: false, heureValidation: new Date() }));

    // Une fiche signée pour ce chapitre, pour que progression/avancement aient quelque chose à montrer.
    const bureauEtudiant = etu;
    await request(app.getHttpServer())
      .post("/inscriptions")
      .set("Cookie", cookieScolarite)
      .send({ etudiantId, classeId: classe.body.id, anneeId: annee.body.id, dateInscription: "2020-01-01" })
      .expect(201);
    await request(app.getHttpServer())
      .post("/bureaux")
      .set("Cookie", cookieScolarite)
      .send({ classeId: classe.body.id, anneeId: annee.body.id, etudiantId: bureauEtudiant.id, role: "delegue", dateElection: "2020-09-01" })
      .expect(201);
    const soumission = await request(app.getHttpServer())
      .post(`/seances/${seance.id}/fiche`)
      .set("Cookie", cookieEtudiant)
      .send({ contenuTraite: "Introduction", remarques: "", chapitreIds: [chapitre.body.id] })
      .expect(200);
    // Liste PLATE `x1,y1,x2,y2,…`, jamais un tableau de paires `[x,y]` (voir suivi/signature.ts).
    const points: number[] = [];
    for (let i = 0; i <= 20; i++) points.push(50 + i * 15, 50);
    await request(app.getHttpServer()).post(`/fiches/${soumission.body.id}/signature`).set("Cookie", cookieEnseignant).send({ traits: [points] }).expect(200);
  });

  afterAll(async () => {
    await dataSource.query('DELETE FROM "fiches_chapitres"');
    await dataSource.query('DELETE FROM "fiches_de_cours"');
    await dataSource.query('DELETE FROM "bureaux_de_classe"');
    await dataSource.query('DELETE FROM "presences"');
    await dataSource.query('DELETE FROM "inscriptions"');
    await dataSource.query('DELETE FROM "seances"');
    await dataSource.query('DELETE FROM "emplois_du_temps"');
    await dataSource.query('DELETE FROM "chapitres"');
    await dataSource.query('DELETE FROM "ues"');
    await dataSource.query('DELETE FROM "classes"');
    await dataSource.query('DELETE FROM "semestres"');
    await dataSource.query('DELETE FROM "annees_academiques"');
    await dataSource.query('DELETE FROM "salles"');
    if (departementId) await departements.delete({ id: departementId });
    if (idsUtilisateurs.length > 0) await utilisateurs.delete(idsUtilisateurs);
    await app.close();
  });

  it("CU22 : le tableau de bord est accessible à la scolarité/direction, refusé à l'enseignant", async () => {
    const r = await request(app.getHttpServer()).get("/tableau-de-bord").set("Cookie", cookieScolarite).expect(200);
    expect(r.body).toHaveProperty("seancesEffectuees");
    expect(r.body).toHaveProperty("justificatifsEnAttente");
    expect(r.body.seancesEffectuees).toBe(1);
    expect(r.body.absencesNonJustifiees).toBe(1);

    await request(app.getHttpServer()).get("/tableau-de-bord").set("Cookie", cookieEnseignant).expect(403);
  });

  it("notifications : forme {ton,texte,lien}, et couvre scolarité/étudiant/enseignant", async () => {
    // Une nouvelle séance + fiche NON signée sur le même créneau, pour déclencher « fiche à signer » côté
    // enseignant sans perturber la fiche déjà signée utilisée par les tests progression/avancement ci-dessus.
    const seances = dataSource.getRepository(SeanceEntity);
    const emploisDuTemps = dataSource.getRepository(EmploiDuTempsEntity);
    const creneauExistant = await emploisDuTemps.findOneOrFail({ where: { ueId } });
    const seanceNonSignee = await seances.save(
      seances.create({ id: genererId("sea"), emploiDuTempsId: creneauExistant.id, date: "2024-02-05", heureDebut: "08:00", heureFin: "10:00", statut: "effectuee", horodatageCloture: new Date() }),
    );
    await request(app.getHttpServer())
      .post(`/seances/${seanceNonSignee.id}/fiche`)
      .set("Cookie", cookieEtudiant)
      .send({ contenuTraite: "Suite", remarques: "", chapitreIds: [chapitreId] })
      .expect(200);

    const notifsEns = await request(app.getHttpServer()).get("/notifications").set("Cookie", cookieEnseignant).expect(200);
    const aSigner = notifsEns.body.find((n: { texte: string }) => n.texte.includes("à signer"));
    expect(aSigner).toMatchObject({ ton: "warning", texte: "1 fiche de cours à signer.", lien: "/enseignant/fiches", lue: false });

    // Justificatif sur l'absence posée en `beforeAll` : la scolarité doit le voir en attente...
    const mesPresences = await request(app.getHttpServer()).get("/presences/moi").set("Cookie", cookieEtudiant).expect(200);
    const presenceId = mesPresences.body[0].id as string;
    await request(app.getHttpServer())
      .post(`/presences/${presenceId}/justificatif`)
      .set("Cookie", cookieEtudiant)
      .field("motif", "Certificat médical")
      .attach("fichier", Buffer.from("%PDF-1.4 test"), { filename: "j.pdf", contentType: "application/pdf" })
      .expect(201);

    const notifsScol = await request(app.getHttpServer()).get("/notifications").set("Cookie", cookieScolarite).expect(200);
    expect(notifsScol.body).toContainEqual(expect.objectContaining({ ton: "warning", texte: "1 justificatif d'absence en attente de traitement.", lien: "/scolarite/justificatifs", lue: false }));

    // Ouvrir ses notifications les marque lues : le compteur retombe, et elles ne reviennent pas « non lues »
    // tant que leur texte ne change pas.
    await request(app.getHttpServer()).post("/notifications/lues").set("Cookie", cookieScolarite).expect(204);
    const lues = await request(app.getHttpServer()).get("/notifications").set("Cookie", cookieScolarite).expect(200);
    expect(lues.body.length).toBeGreaterThan(0);
    expect(lues.body.every((n: { lue: boolean }) => n.lue)).toBe(true);

    // ...puis une fois décidé, l'étudiant doit voir la décision (pas avant : `dateValidationJustificatif` null).
    const notifsEtuAvant = await request(app.getHttpServer()).get("/notifications").set("Cookie", cookieEtudiant).expect(200);
    expect(notifsEtuAvant.body.some((n: { lien: string }) => n.lien === "/etudiant/presences")).toBe(false);

    await request(app.getHttpServer()).post(`/presences/${presenceId}/decision`).set("Cookie", cookieScolarite).send({ decision: "valide" }).expect(200);

    const notifsEtuApres = await request(app.getHttpServer()).get("/notifications").set("Cookie", cookieEtudiant).expect(200);
    expect(notifsEtuApres.body).toContainEqual(expect.objectContaining({ ton: "accent", texte: "Justificatif validé pour l'absence du 2024-01-08.", lien: "/etudiant/presences" }));
  });

  it("CU15 : l'assiduité des cours de l'enseignant reflète le taux de présence réel", async () => {
    const r = await request(app.getHttpServer()).get("/assiduite-cours").set("Cookie", cookieEnseignant).expect(200);
    // 2 séances "effectuee" réelles sur ce créneau à ce stade : celle posée en `beforeAll` (2024-01-08) et
    // `seanceNonSignee` (2024-02-05, test précédent « notifications »), toutes deux dans la fenêtre du semestre.
    expect(r.body.seances).toHaveLength(2);
    expect(r.body.etudiants).toHaveLength(1);
    expect(r.body.etudiants[0].taux).toBe(0); // absent sur l'unique séance où il a une présence enregistrée
  });

  it("CU24 : export CSV avec le bon contrôle de rôle par état", async () => {
    const csvDashboard = await request(app.getHttpServer()).get("/export?etat=tableau-de-bord").set("Cookie", cookieDirection).expect(200);
    expect(csvDashboard.headers["content-type"]).toMatch(/text\/csv/);
    expect(csvDashboard.text.split("\n")[0]).toContain("Type");

    // assiduite-cours est réservé à l'enseignant, refusé à la scolarité.
    await request(app.getHttpServer()).get("/export?etat=assiduite-cours").set("Cookie", cookieScolarite).expect(403);
    const csvAssiduite = await request(app.getHttpServer()).get("/export?etat=assiduite-cours").set("Cookie", cookieEnseignant).expect(200);
    expect(csvAssiduite.text).toContain("Taux (%)");

    const csvProgression = await request(app.getHttpServer()).get(`/export?etat=progression&ueId=${ueId}`).set("Cookie", cookieEnseignant).expect(200);
    expect(csvProgression.text).toContain("Introduction");
    expect(csvProgression.text).toContain("termine"); // le chapitre a été traité (fiche signée)

    const csvAvancement = await request(app.getHttpServer()).get("/export?etat=avancement").set("Cookie", cookieDirection).expect(200);
    expect(csvAvancement.text).toContain("Avancement (%)");
    await request(app.getHttpServer()).get("/export?etat=avancement").set("Cookie", cookieEnseignant).expect(403);

    const echec = await request(app.getHttpServer()).get("/export?etat=inexistant").set("Cookie", cookieDirection).expect(400);
    expect(echec.body.code).toBe("INVALIDE");
  });
});
