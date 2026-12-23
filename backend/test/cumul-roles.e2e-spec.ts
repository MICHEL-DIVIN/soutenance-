import { INestApplication } from "@nestjs/common";
import { getDataSourceToken } from "@nestjs/typeorm";
import request from "supertest";
import type { DataSource, Repository } from "typeorm";
import { connexionScolarite } from "./utils/scolarite.js";
import { creerAppDeTest } from "./utils/creer-app.js";
import { PersonnelAdministratifEntity } from "../src/identity/entities/personnel-administratif.entity.js";
import { EnseignantEntity } from "../src/identity/entities/enseignant.entity.js";
import { AdministrateurEntity } from "../src/identity/entities/administrateur.entity.js";
import { UtilisateurEntity } from "../src/identity/entities/utilisateur.entity.js";
import { hacherMotDePasse } from "../src/auth/securite.js";
import { genererId } from "../src/common/util/id-generator.js";
import { numeroTest } from "./utils/numeros.js";

/**
 * Cumul de deux rôles sur un même compte : un enseignant qui exerce aussi une fonction administrative
 * (Scolarité, puis Direction). Deux enseignants A et B ont chacun une séance aujourd'hui, dans deux classes
 * différentes ; seul A reçoit un rôle administratif.
 */
const JOURS_FR = ["dimanche", "lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi"] as const;
const deux = (n: number) => String(n).padStart(2, "0");
const formatDate = (d: Date) => `${d.getFullYear()}-${deux(d.getMonth() + 1)}-${deux(d.getDate())}`;
const formatHeure = (d: Date) => `${deux(d.getHours())}:${deux(d.getMinutes())}`;

// Le créneau de ce fichier doit démarrer "maintenant" (séance en cours, QR, appel) : aucun cours n'existe le dimanche
// (`JOURS` du backend), donc, comme pour le pointage et le suivi, ce fichier est sauté ce jour précis.
describe.skipIf(new Date().getDay() === 0)("Cumul enseignant + rôle administratif (e2e)", () => {
  let app: INestApplication;

  // Classes et salles : créées par la division de la scolarité et des examens (RG14).
  let cookieSco: string | undefined;
  const sco = async () => (cookieSco ??= await connexionScolarite(app));
  let dataSource: DataSource;
  let utilisateurs: Repository<UtilisateurEntity>;
  const idsUtilisateurs: string[] = [];

  let cookieDirection: string;
  let cookieAdmin: string;
  let cookieA: string;
  let enseignantA: { id: string; identifiant: string };
  let enseignantB: { id: string; identifiant: string };
  let seanceA: string;
  let seanceB: string;
  const aujourdhui = formatDate(new Date());

  const http = () => request(app.getHttpServer());

  async function connexion(identifiant: string): Promise<string> {
    const r = await http().post("/auth/connexion").send({ identifiant, motDePasse: "Azerty12" }).expect(200);
    const cookie = r.headers["set-cookie"];
    return (Array.isArray(cookie) ? cookie[0] : cookie) as string;
  }

  async function creerEnseignant(): Promise<{ id: string; identifiant: string }> {
    const identifiant = `e2e_cumul_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const e = utilisateurs.manager.create(EnseignantEntity, {
      id: genererId("usr"), identifiant, matricule: identifiant, nom: "Enseignant", prenom: "Cumul",
      contact: numeroTest(), specialite: "Info", statutCompte: "actif", motDePasseHash: await hacherMotDePasse("Azerty12"),
    });
    await utilisateurs.manager.save(e);
    idsUtilisateurs.push(e.id);
    return { id: e.id, identifiant };
  }

  /** Change le rôle administratif de A par l'espace de l'administrateur, comme dans l'application. */
  async function donnerRole(roleAdministratif: "Gestionnaire de scolarité" | "Direction" | null) {
    await http().patch(`/administration/enseignants/${enseignantA.id}/role`).set("Cookie", cookieAdmin).send({ roleAdministratif }).expect(200);
  }

  async function mesSeancesDuJour(cookie: string): Promise<string[]> {
    const r = await http().get(`/seances?du=${aujourdhui}&au=${aujourdhui}`).set("Cookie", cookie).expect(200);
    return (r.body as { id: string }[]).map((s) => s.id);
  }

  beforeAll(async () => {
    app = await creerAppDeTest();
    dataSource = app.get<DataSource>(getDataSourceToken());
    utilisateurs = dataSource.getRepository(UtilisateurEntity);

    const direction = utilisateurs.manager.create(PersonnelAdministratifEntity, {
      id: genererId("usr"), identifiant: `e2e_cumul_dir_${Date.now()}`, nom: "Test", prenom: "Direction",
      contact: numeroTest(), fonction: "Direction", statutCompte: "actif", motDePasseHash: await hacherMotDePasse("Azerty12"),
    });
    await utilisateurs.manager.save(direction);
    idsUtilisateurs.push(direction.id);
    cookieDirection = await connexion(direction.identifiant);

    const admin = utilisateurs.manager.create(AdministrateurEntity, {
      id: genererId("usr"), identifiant: `e2e_cumul_admin_${Date.now()}`, nom: "Test", prenom: "Admin",
      contact: numeroTest(), statutCompte: "actif", motDePasseHash: await hacherMotDePasse("Azerty12"),
    });
    await utilisateurs.manager.save(admin);
    idsUtilisateurs.push(admin.id);
    cookieAdmin = await connexion(admin.identifiant);

    enseignantA = await creerEnseignant();
    enseignantB = await creerEnseignant();

    // Structure LMD : un parcours de Génie logiciel qui couvre la Licence 2 et la Licence 3.
    const marque = Date.now();
    const cycle = await http().post("/cycles").set("Cookie", cookieDirection).send({ nom: `Licence cumul ${marque}`, code: `CUM${marque}`, nbAnnees: 3 }).expect(201);
    const filiere = await http().post("/filieres").set("Cookie", cookieDirection).send({ nom: `GL cumul ${marque}`, code: `CUM-${marque}` }).expect(201);
    const parcours = await http().post("/parcours").set("Cookie", cookieDirection)
      .send({ nom: "Génie logiciel", code: `GLCUM${marque}`, troncCommun: false, filiereId: filiere.body.id, cycleId: cycle.body.id }).expect(201);
    // Semestres S3 (Licence 2) et S5 (Licence 3) du parcours.
    const semestres = new Map<number, string>();
    for (const [numero, niveauId] of [[3, "niv_L2"], [5, "niv_L3"]] as const) {
      const r = await http().post("/semestres").set("Cookie", cookieDirection).send({ filiereId: filiere.body.id, cycleId: cycle.body.id, niveauId, parcoursId: parcours.body.id, numero }).expect(201);
      semestres.set(numero, r.body.id as string);
    }
    const semestre = (n: number) => semestres.get(n)!;
    const salle1 = await http().post("/salles").set("Cookie", await sco()).send({ nom: "CUM1", capacite: 30 }).expect(201);
    const salle2 = await http().post("/salles").set("Cookie", await sco()).send({ nom: "CUM2", capacite: 30 }).expect(201);
    const refsClasse = { codeMatricule: "LC", filiereId: filiere.body.id, cycleId: cycle.body.id, parcoursId: parcours.body.id };
    const classe1 = await http().post("/classes").set("Cookie", await sco()).send({ ...refsClasse, nom: "L3 GL cumul", niveauId: "niv_L3" }).expect(201);
    const classe2 = await http().post("/classes").set("Cookie", await sco()).send({ ...refsClasse, nom: "L2 GL cumul", niveauId: "niv_L2" }).expect(201);
    const annee = await http().post("/annees").set("Cookie", cookieDirection).send({ libelle: "Test cumul", dateDebut: "2020-01-01", dateFin: "2030-12-31" }).expect(201);
    const ouverture1 = await http().post("/classes-annees").set("Cookie", await sco()).send({ classeId: classe1.body.id, anneeId: annee.body.id, salleId: salle1.body.id }).expect(201);
    const ouverture2 = await http().post("/classes-annees").set("Cookie", await sco()).send({ classeId: classe2.body.id, anneeId: annee.body.id, salleId: salle2.body.id }).expect(201);
    // Semestres S5 (Licence 3) et S3 (Licence 2) de l'année, d'un jour chacun : aujourd'hui.
    const s5 = await http().post(`/annees/${annee.body.id}/semestres`).set("Cookie", cookieDirection).send({ semestreId: semestre(5), dateDebut: aujourdhui, dateFin: aujourdhui }).expect(201);
    const s3 = await http().post(`/annees/${annee.body.id}/semestres`).set("Cookie", cookieDirection).send({ semestreId: semestre(3), dateDebut: aujourdhui, dateFin: aujourdhui }).expect(201);
    // Une UE se déroule dans un semestre (modèle du CFI) ; elle est ouverte pour l'année (anneeId).
    const ueS5 = await http().post("/unites").set("Cookie", cookieDirection).send({ parcoursId: parcours.body.id, anneeId: annee.body.id, semestreId: semestre(5), code: `CUM-UE5-${marque}`, nom: `Réseaux S5 ${marque}` }).expect(201);
    const ueS3 = await http().post("/unites").set("Cookie", cookieDirection).send({ parcoursId: parcours.body.id, anneeId: annee.body.id, semestreId: semestre(3), code: `CUM-UE3-${marque}`, nom: `Réseaux S3 ${marque}` }).expect(201);
    const ue = await http().post("/ues").set("Cookie", cookieDirection).send({ uniteId: ueS5.body.id, nom: "Réseaux", code: "CUM-1", volumeHoraire: 40 }).expect(201);
    const ueL2 = await http().post("/ues").set("Cookie", cookieDirection).send({ uniteId: ueS3.body.id, nom: "Réseaux L2", code: "CUM-2", volumeHoraire: 40 }).expect(201);

    const maintenant = new Date();
    const creneau = { jour: JOURS_FR[maintenant.getDay()], heureDebut: formatHeure(new Date(maintenant.getTime() - 5 * 60_000)),
      heureFin: formatHeure(new Date(maintenant.getTime() + 55 * 60_000)), ueId: ue.body.id };
    await http().post("/creneaux").set("Cookie", cookieDirection).send({ ...creneau, enseignantId: enseignantA.id, classeAnneeId: ouverture1.body.id }).expect(201);
    await http().post("/creneaux").set("Cookie", cookieDirection).send({ ...creneau, ueId: ueL2.body.id, enseignantId: enseignantB.id, classeAnneeId: ouverture2.body.id }).expect(201);
    await http().post(`/semestres-annees/${s5.body.id}/publication`).set("Cookie", cookieDirection).expect(200);
    await http().post(`/semestres-annees/${s3.body.id}/publication`).set("Cookie", cookieDirection).expect(200);

    const seances = await http().get(`/seances?du=${aujourdhui}&au=${aujourdhui}`).set("Cookie", cookieDirection).expect(200);
    seanceA = seances.body.find((s: { enseignant: { id: string } }) => s.enseignant.id === enseignantA.id).id;
    seanceB = seances.body.find((s: { enseignant: { id: string } }) => s.enseignant.id === enseignantB.id).id;

    cookieA = await connexion(enseignantA.identifiant);
  });

  afterAll(async () => {
    await dataSource.query('DELETE FROM "presences"');
    await dataSource.query('DELETE FROM "seances"');
    await dataSource.query('DELETE FROM "emplois_du_temps"');
    await dataSource.query('DELETE FROM "ues"');
    await dataSource.query('DELETE FROM "ues_annees"');
    await dataSource.query('DELETE FROM "unites_enseignement"');
    await dataSource.query('DELETE FROM "classes_annees"');
    await dataSource.query('DELETE FROM "classes"');
    // Le catalogue « semestres » (S1 à S10) reste : seules les dates de l'année (semestres_annees) partent avec elle.
    await dataSource.query('DELETE FROM "semestres_annees"');
    await dataSource.query('DELETE FROM "annees_academiques"');
    await dataSource.query('DELETE FROM "salles"');
    await dataSource.query('DELETE FROM "semestres"');
    await dataSource.query('DELETE FROM "parcours"');
    await dataSource.query('DELETE FROM "filieres"');
    await dataSource.query('DELETE FROM "cycles"');
    await dataSource.query('DELETE FROM "sessions"');
    await utilisateurs.delete(idsUtilisateurs);
    await app.close();
  });

  it("1. sans rôle administratif : enseignant seul, aucun accès Scolarité ni Direction, ne voit que sa séance", async () => {
    const moi = await http().get("/auth/moi").set("Cookie", cookieA).expect(200);
    expect(moi.body.roles).toEqual(["enseignant"]);
    await http().get("/etudiants").set("Cookie", cookieA).expect(403);
    await http().get("/justificatifs").set("Cookie", cookieA).expect(403);
    await http().get("/enseignants").set("Cookie", cookieA).expect(403);
    expect(await mesSeancesDuJour(cookieA)).toEqual([seanceA]);
  });

  it("2. la Direction donne le rôle Scolarité : effet immédiat sur la session déjà ouverte, sans reconnexion", async () => {
    await donnerRole("Gestionnaire de scolarité");
    const moi = await http().get("/auth/moi").set("Cookie", cookieA).expect(200);
    expect(moi.body.roles).toEqual(["enseignant", "scolarite"]);
    expect(moi.body.profil.role).toBe("enseignant"); // rôle « principal » : celui qui choisit l'espace d'arrivée sur le web et le mobile
    expect(moi.body.profil.type).toBe("enseignant");
  });

  it("3. enseignant + Scolarité : ouvre les écrans Scolarité, toujours pas ceux de la Direction", async () => {
    await http().get("/etudiants").set("Cookie", cookieA).expect(200);
    await http().get("/justificatifs").set("Cookie", cookieA).expect(200);
    await http().get("/bureaux").set("Cookie", cookieA).expect(200);
    await http().get("/enseignants").set("Cookie", cookieA).expect(403);
  });

  it("4. enseignant + Scolarité : garde son rôle d'enseignant (démarrer sa séance, QR, appel)", async () => {
    const d = await http().post(`/seances/${seanceA}/demarrage`).set("Cookie", cookieA).expect(200);
    expect(d.body.statut).toBe("en_cours");
    await http().get(`/seances/${seanceA}/qr`).set("Cookie", cookieA).expect(200);
    await http().get(`/seances/${seanceA}/appel`).set("Cookie", cookieA).expect(200);
  });

  it("5. enseignant + Scolarité : ne peut ni démarrer ni lire l'appel de la séance d'un collègue", async () => {
    await http().post(`/seances/${seanceB}/demarrage`).set("Cookie", cookieA).expect(403);
    await http().get(`/seances/${seanceB}/appel`).set("Cookie", cookieA).expect(403);
  });

  it("6. enseignant + Scolarité : « Mes séances » ne liste que ses propres séances", async () => {
    // Les écrans enseignant (web /enseignant/seances, mobile accueil, appel, séances) appellent
    // GET /seances?du=..&au=.. sans filtre d'enseignant et comptent sur le serveur pour filtrer.
    expect(await mesSeancesDuJour(cookieA)).toEqual([seanceA]);
    const creneaux = await http().get("/creneaux").set("Cookie", cookieA).expect(200);
    expect((creneaux.body as { enseignant: { id: string } }[]).every((c) => c.enseignant.id === enseignantA.id)).toBe(true);
  });

  it("6 bis. enseignant + Scolarité : les écrans Scolarité/Direction obtiennent tout l'établissement en le demandant", async () => {
    const r = await http().get(`/seances?du=${aujourdhui}&au=${aujourdhui}&perimetre=etablissement`).set("Cookie", cookieA).expect(200);
    expect((r.body as { id: string }[]).map((s) => s.id).sort()).toEqual([seanceA, seanceB].sort());
    const creneaux = await http().get("/creneaux?perimetre=etablissement").set("Cookie", cookieA).expect(200);
    expect((creneaux.body as { enseignant: { id: string } }[]).some((c) => c.enseignant.id === enseignantB.id)).toBe(true);
    await http().get(`/seances?perimetre=tout`).set("Cookie", cookieA).expect(400);
  });

  it("7. la Direction remplace le rôle par Direction : accès Direction, plus d'accès Scolarité", async () => {
    await donnerRole("Direction");
    const moi = await http().get("/auth/moi").set("Cookie", cookieA).expect(200);
    expect(moi.body.roles).toEqual(["enseignant", "direction"]);
    await http().get("/enseignants").set("Cookie", cookieA).expect(200);
    await http().get("/etudiants").set("Cookie", cookieA).expect(403);
    await http().get(`/seances/${seanceA}/qr`).set("Cookie", cookieA).expect(200);
  });

  it("8. un seul rôle administratif à la fois : une valeur inconnue est refusée", async () => {
    await http().patch(`/administration/enseignants/${enseignantA.id}/role`).set("Cookie", cookieAdmin).send({ roleAdministratif: "Comptable" }).expect(400);
    await http().patch(`/administration/enseignants/${enseignantA.id}/role`).set("Cookie", cookieAdmin).send({ roleAdministratif: ["Direction", "Gestionnaire de scolarité"] }).expect(400);
  });

  it("9. retrait du rôle : retour immédiat au seul rôle d'enseignant, la séance en cours continue", async () => {
    await donnerRole(null);
    const moi = await http().get("/auth/moi").set("Cookie", cookieA).expect(200);
    expect(moi.body.roles).toEqual(["enseignant"]);
    await http().get("/enseignants").set("Cookie", cookieA).expect(403);
    await http().get("/etudiants").set("Cookie", cookieA).expect(403);
    await http().get(`/seances/${seanceA}/qr`).set("Cookie", cookieA).expect(200);
    expect(await mesSeancesDuJour(cookieA)).toEqual([seanceA]);
    // Sans rôle administratif, demander le périmètre établissement ne donne rien de plus.
    const r = await http().get(`/seances?du=${aujourdhui}&au=${aujourdhui}&perimetre=etablissement`).set("Cookie", cookieA).expect(200);
    expect((r.body as { id: string }[]).map((s) => s.id)).toEqual([seanceA]);
  });

  it("9 bis. la Scolarité seule (sans rôle d'enseignant) voit toujours tout, sans paramètre", async () => {
    const scol = utilisateurs.manager.create(PersonnelAdministratifEntity, {
      id: genererId("usr"), identifiant: `e2e_cumul_scol_${Date.now()}`, nom: "Test", prenom: "Scolarité",
      contact: numeroTest(), fonction: "Gestionnaire de scolarité", statutCompte: "actif", motDePasseHash: await hacherMotDePasse("Azerty12"),
    });
    await utilisateurs.manager.save(scol);
    idsUtilisateurs.push(scol.id);
    const ids = await mesSeancesDuJour(await connexion(scol.identifiant));
    expect(ids.sort()).toEqual([seanceA, seanceB].sort());
  });

  it("10. l'enseignant ne peut pas s'attribuer lui-même un rôle administratif", async () => {
    await http().patch(`/enseignants/${enseignantA.id}`).set("Cookie", cookieA).send({ roleAdministratif: "Direction" }).expect(403);
    await http().patch(`/administration/enseignants/${enseignantA.id}/role`).set("Cookie", cookieA).send({ roleAdministratif: "Direction" }).expect(403);
    const moi = await http().get("/auth/moi").set("Cookie", cookieA).expect(200);
    expect(moi.body.roles).toEqual(["enseignant"]);
  });

  it("11. la division des affaires pédagogiques attribue aussi le rôle depuis la fiche enseignant (RG39)", async () => {
    await http().patch(`/enseignants/${enseignantA.id}`).set("Cookie", cookieDirection).send({ roleAdministratif: "Gestionnaire de scolarité" }).expect(200);
    expect((await http().get("/auth/moi").set("Cookie", cookieA).expect(200)).body.roles).toEqual(["enseignant", "scolarite"]);
    await http().patch(`/enseignants/${enseignantA.id}`).set("Cookie", cookieDirection).send({ roleAdministratif: null }).expect(200);
    expect((await http().get("/auth/moi").set("Cookie", cookieA).expect(200)).body.roles).toEqual(["enseignant"]);
  });
});
