import { INestApplication } from "@nestjs/common";
import { getDataSourceToken } from "@nestjs/typeorm";
import request from "supertest";
import type { DataSource, Repository } from "typeorm";
import { connexionScolarite } from "./utils/scolarite.js";
import { creerAppDeTest } from "./utils/creer-app.js";
import { PersonnelAdministratifEntity } from "../src/identity/entities/personnel-administratif.entity.js";
import { EnseignantEntity } from "../src/identity/entities/enseignant.entity.js";
import { UtilisateurEntity } from "../src/identity/entities/utilisateur.entity.js";
import { DepartementEntity } from "../src/planification/entities/departement.entity.js";
import { hacherMotDePasse } from "../src/auth/securite.js";
import { genererId } from "../src/common/util/id-generator.js";
import { numeroTest } from "./utils/numeros.js";

const JOURS_FR = ["dimanche", "lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi"] as const;

/** Format `YYYY-MM-DD` en heure LOCALE (jamais `toISOString`, qui est UTC et peut faire glisser la date). */
function formatDate(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
function ajouterJours(base: Date, n: number): Date {
  const d = new Date(base);
  d.setDate(d.getDate() + n);
  return d;
}

// Dates calculées par rapport à AUJOURD'HUI (jamais de date fixe : la règle métier « pas de report dans le
// passé » compare à l'horloge réelle, un test daté dans une année passée échouerait silencieusement).
const AUJOURDHUI = new Date();
const DATE_DEBUT_SEMESTRE = formatDate(AUJOURDHUI);
const DATE_FIN_SEMESTRE = formatDate(ajouterJours(AUJOURDHUI, 20));
/** `JOURS` (côté backend) exclut le dimanche (pas de cours) - décale d'un jour si la date tombe dessus,
 * pour que le test reste valable tous les jours de la semaine, dimanche compris. */
function jourOuvrable(d: Date): Date {
  return d.getDay() === 0 ? ajouterJours(d, 1) : d;
}
const DATE_JOUR_1 = jourOuvrable(AUJOURDHUI); // garantit au moins une occurrence dès le début du semestre
const DATE_JOUR_2 = jourOuvrable(ajouterJours(DATE_JOUR_1, 1));
const JOUR_1 = JOURS_FR[DATE_JOUR_1.getDay()];
const JOUR_2 = JOURS_FR[DATE_JOUR_2.getDay()];
/**
 * Cible de report valable quel que soit le jour d'exécution : dans le semestre, jamais un dimanche (refusé par la
 * règle métier) ni un jour de la semaine où les créneaux du test ont déjà cours (le même enseignant, la même salle
 * et la même classe y seraient occupés). L'ancienne cible fixe (aujourd'hui + 20 jours) tombait un dimanche chaque
 * lundi : le test échouait un jour sur sept.
 */
function dateReportSure(): string {
  const exclus = new Set([0, DATE_JOUR_1.getDay(), DATE_JOUR_2.getDay()]);
  for (let n = 20; n >= 1; n--) {
    const d = ajouterJours(AUJOURDHUI, n);
    if (!exclus.has(d.getDay())) return formatDate(d);
  }
  throw new Error("Aucune date de report possible dans le semestre de test.");
}
const DATE_REPORT_SURE = dateReportSure();
/** Première séance prévue d'un jour à venir : celle d'aujourd'hui peut être déjà terminée selon l'heure à laquelle
 * les tests tournent, et une séance non assurée ne se modifie plus. */
const aVenir = (seances: { id: string; statut: string; date: string }[]) => seances.find((s) => s.statut === "prevue" && s.date > DATE_DEBUT_SEMESTRE)!;

describe("Créneaux & séances (e2e)", () => {
  let app: INestApplication;
  // Classes et salles : créées par la division de la scolarité et des examens (RG14).
  let cookieSco: string | undefined;
  const sco = async () => (cookieSco ??= await connexionScolarite(app));
  let dataSource: DataSource;
  let utilisateurs: Repository<UtilisateurEntity>;
  let departements: Repository<DepartementEntity>;
  const idsUtilisateurs: string[] = [];
  const idsDepartements: string[] = []; // suppression en cascade (RESTRICT plus haut, CASCADE plus bas) gérée à la main ci-dessous

  let cookieDirection: string;
  let departementId: string;
  let classeId: string;
  let ueId: string;
  let salleAId: string;
  let salleBId: string;
  let anneeId: string;
  let semestreId: string;
  let enseignantId: string;
  let enseignant2Id: string;

  async function connexion(identifiant: string, motDePasse = "Azerty12"): Promise<string> {
    const r = await request(app.getHttpServer()).post("/auth/connexion").send({ identifiant, motDePasse }).expect(200);
    const cookie = r.headers["set-cookie"];
    return (Array.isArray(cookie) ? cookie[0] : cookie) as string;
  }

  async function creerPersonnel(fonction: "Direction" | "Gestionnaire de scolarité"): Promise<string> {
    const p = utilisateurs.manager.create(PersonnelAdministratifEntity, {
      id: genererId("usr"),
      identifiant: `e2e_${fonction === "Direction" ? "direction" : "scol"}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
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

  async function creerEnseignant(): Promise<{ id: string; identifiant: string }> {
    const identifiant = `e2e_ens_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const e = utilisateurs.manager.create(EnseignantEntity, {
      id: genererId("usr"),
      identifiant,
      nom: "Enseignant",
      prenom: "Test",
      contact: numeroTest(),
      matricule: identifiant,
      specialite: "Info",
      statutCompte: "actif",
      motDePasseHash: await hacherMotDePasse("Azerty12"),
    });
    await utilisateurs.manager.save(e);
    idsUtilisateurs.push(e.id);
    return { id: e.id, identifiant };
  }

  beforeAll(async () => {
    app = await creerAppDeTest();
    dataSource = app.get<DataSource>(getDataSourceToken());
    utilisateurs = dataSource.getRepository(UtilisateurEntity);
    departements = dataSource.getRepository(DepartementEntity);

    cookieDirection = await connexion(await creerPersonnel("Direction"));

    const dep = await request(app.getHttpServer()).post("/departements").set("Cookie", cookieDirection).send({ nom: "Info", code: `E2E-${Date.now()}` }).expect(201);
    departementId = dep.body.id;
    idsDepartements.push(departementId);

    const classe = await request(app.getHttpServer())
      .post("/classes")
      .set("Cookie", await sco())
      .send({ codeMatricule: "LC", nom: "L3 GL", filiere: "GL", niveau: "L3", departementId })
      .expect(201);
    classeId = classe.body.id;

    const ue = await request(app.getHttpServer())
      .post("/ues")
      .set("Cookie", cookieDirection)
      .send({ nom: "Réseaux", code: `RES-${Date.now()}`, volumeHoraire: 40, semestreLmd: 5, departementId })
      .expect(201);
    ueId = ue.body.id;

    const salleA = await request(app.getHttpServer()).post("/salles").set("Cookie", await sco()).send({ nom: "A101", capacite: 30, batiment: "A" }).expect(201);
    salleAId = salleA.body.id;
    const salleB = await request(app.getHttpServer()).post("/salles").set("Cookie", await sco()).send({ nom: "B101", capacite: 30, batiment: "B" }).expect(201);
    salleBId = salleB.body.id;

    const annee = await request(app.getHttpServer())
      .post("/annees")
      .set("Cookie", cookieDirection)
      .send({ libelle: "Test", dateDebut: DATE_DEBUT_SEMESTRE, dateFin: DATE_FIN_SEMESTRE })
      .expect(201);
    anneeId = annee.body.id;

    // Semestre commençant AUJOURD'HUI (voir constantes en tête de fichier) : la règle « pas de report dans le
    // passé » compare à l'horloge réelle, une date fixe dans le code finirait toujours par être dépassée.
    const semestre = await request(app.getHttpServer())
      .post("/semestres")
      .set("Cookie", cookieDirection)
      .send({ anneeId, libelle: "S1-test", cycle: "licence", ordre: 1, dateDebut: DATE_DEBUT_SEMESTRE, dateFin: DATE_FIN_SEMESTRE })
      .expect(201);
    semestreId = semestre.body.id;

    const ens1 = await creerEnseignant();
    enseignantId = ens1.id;
    const ens2 = await creerEnseignant();
    enseignant2Id = ens2.id;
  });

  afterAll(async () => {
    if (idsDepartements.length > 0) {
      // La suppression via l'API échouerait (contraintes RESTRICT en cascade) ; nettoyage direct en base,
      // le conteneur de test étant de toute façon jetable.
      await dataSource.query('DELETE FROM "seances"');
      await dataSource.query('DELETE FROM "emplois_du_temps"');
      await dataSource.query('DELETE FROM "chapitres"');
      await dataSource.query('DELETE FROM "ues"');
      await dataSource.query('DELETE FROM "classes"');
      await dataSource.query('DELETE FROM "semestres"');
      await dataSource.query('DELETE FROM "annees_academiques"');
      await dataSource.query('DELETE FROM "salles"');
      await departements.delete(idsDepartements);
    }
    if (idsUtilisateurs.length > 0) await utilisateurs.delete(idsUtilisateurs);
    await app.close();
  });

  it("crée un créneau, refuse un créneau qui chevauche le même enseignant, accepte un jour différent", async () => {
    const creneau1 = await request(app.getHttpServer())
      .post("/creneaux")
      .set("Cookie", cookieDirection)
      .send({ jour: JOUR_1, heureDebut: "08:00", heureFin: "10:00", ueId, enseignantId, classeId, salleId: salleAId, semestreId })
      .expect(201);
    expect(creneau1.body.statut).toBe("brouillon");

    const conflit = await request(app.getHttpServer())
      .post("/creneaux")
      .set("Cookie", cookieDirection)
      .send({ jour: JOUR_1, heureDebut: "09:00", heureFin: "11:00", ueId, enseignantId, classeId: classeId, salleId: salleBId, semestreId })
      .expect(409);
    expect(conflit.body.code).toBe("CONFLIT");

    await request(app.getHttpServer())
      .post("/creneaux")
      .set("Cookie", cookieDirection)
      .send({ jour: JOUR_2, heureDebut: "08:00", heureFin: "10:00", ueId, enseignantId, classeId, salleId: salleAId, semestreId })
      .expect(201);
  });

  it("refuse la création d'un créneau à un rôle qui n'est pas direction", async () => {
    const cookie = await connexion(await creerPersonnel("Gestionnaire de scolarité"));
    await request(app.getHttpServer())
      .post("/creneaux")
      .set("Cookie", cookie)
      .send({ jour: JOUR_1, heureDebut: "14:00", heureFin: "16:00", ueId, enseignantId, classeId, salleId: salleAId, semestreId })
      .expect(403);
  });

  it("publie le semestre et matérialise les séances des deux créneaux", async () => {
    const publication = await request(app.getHttpServer()).post(`/semestres/${semestreId}/publication`).set("Cookie", cookieDirection).expect(200);
    expect(publication.body.creneauxPublies).toBe(2);
    expect(publication.body.seancesCreees).toBeGreaterThan(0);

    const seances = await request(app.getHttpServer()).get(`/seances?semestreId=${semestreId}&du=${DATE_DEBUT_SEMESTRE}&au=${DATE_FIN_SEMESTRE}`).set("Cookie", cookieDirection).expect(200);
    expect(seances.body.length).toBe(publication.body.seancesCreees);

    // La publication est idempotente : rejouée, elle ne crée plus rien.
    const rejouee = await request(app.getHttpServer()).post(`/semestres/${semestreId}/publication`).set("Cookie", cookieDirection).expect(200);
    expect(rejouee.body.seancesCreees).toBe(0);
  });

  it("un enseignant sans rôle administratif ne voit que ses propres séances", async () => {
    const cookieEns = await connexion((await utilisateurs.findOneOrFail({ where: { id: enseignantId } })).identifiant);
    const r = await request(app.getHttpServer())
      .get(`/seances?du=${DATE_DEBUT_SEMESTRE}&au=${DATE_FIN_SEMESTRE}`)
      .set("Cookie", cookieEns)
      .expect(200);
    expect(r.body.length).toBeGreaterThan(0);
    expect(r.body.every((s: { enseignant: { id: string } }) => s.enseignant.id === enseignantId)).toBe(true);
  });

  it("reporte une séance sans muter l'originale, puis refuse de la reporter une seconde fois", async () => {
    const liste = await request(app.getHttpServer()).get(`/seances?semestreId=${semestreId}&du=${DATE_DEBUT_SEMESTRE}&au=${DATE_FIN_SEMESTRE}`).set("Cookie", cookieDirection).expect(200);
    const original = aVenir(liste.body);

    const report = await request(app.getHttpServer()).post(`/seances/${original.id}/report`).set("Cookie", cookieDirection).send({ date: DATE_REPORT_SURE }).expect(201);
    expect(report.body.reportDeId).toBe(original.id);
    expect(report.body.statut).toBe("prevue");

    const relue = await request(app.getHttpServer()).get(`/seances/${original.id}`).set("Cookie", cookieDirection).expect(200);
    expect(relue.body.statut).toBe("reportee");

    await request(app.getHttpServer()).post(`/seances/${original.id}/report`).set("Cookie", cookieDirection).send({ date: DATE_REPORT_SURE }).expect(400);
  });

  it("annule une séance puis refuse une seconde annulation", async () => {
    const liste = await request(app.getHttpServer()).get(`/seances?semestreId=${semestreId}&du=${DATE_DEBUT_SEMESTRE}&au=${DATE_FIN_SEMESTRE}`).set("Cookie", cookieDirection).expect(200);
    const cible = aVenir(liste.body);
    const tracesAnnulation = async () =>
      (await dataSource.query(`SELECT 1 FROM "journal_actions" WHERE "action" = 'seance_annulee' AND "cible" LIKE $1`, [`Réseaux, L3 GL, ${cible.date}%`])).length as number;
    const avant = await tracesAnnulation();

    await request(app.getHttpServer()).post(`/seances/${cible.id}/annulation`).set("Cookie", cookieDirection).expect(200);
    const echec = await request(app.getHttpServer()).post(`/seances/${cible.id}/annulation`).set("Cookie", cookieDirection).expect(400);
    expect(echec.body.code).toBe("INVALIDE");
    // Journal de tous les utilisateurs : l'annulation réussie est tracée une seule fois (le refus n'écrit rien).
    expect(await tracesAnnulation()).toBe(avant + 1);
    const [derniere] = await dataSource.query(`SELECT "auteur" FROM "journal_actions" WHERE "action" = 'seance_annulee' ORDER BY "date" DESC LIMIT 1`);
    expect(derniere.auteur).toContain("Direction");
  });

  it("change la salle d'une séance", async () => {
    const liste = await request(app.getHttpServer()).get(`/seances?semestreId=${semestreId}&du=${DATE_DEBUT_SEMESTRE}&au=${DATE_FIN_SEMESTRE}`).set("Cookie", cookieDirection).expect(200);
    const cible = aVenir(liste.body);

    const modifiee = await request(app.getHttpServer()).post(`/seances/${cible.id}/salle`).set("Cookie", cookieDirection).send({ salleId: salleBId }).expect(200);
    expect(modifiee.body.salleId).toBe(salleBId);
  });

  it("liste les remplaçants possibles (hors titulaire) puis affecte un remplaçant disponible", async () => {
    const liste = await request(app.getHttpServer()).get(`/seances?semestreId=${semestreId}&du=${DATE_DEBUT_SEMESTRE}&au=${DATE_FIN_SEMESTRE}`).set("Cookie", cookieDirection).expect(200);
    const cible = aVenir(liste.body);

    const remplacants = await request(app.getHttpServer()).get(`/seances/${cible.id}/remplacants`).set("Cookie", cookieDirection).expect(200);
    expect(remplacants.body.some((e: { id: string }) => e.id === enseignantId)).toBe(false);
    expect(remplacants.body.some((e: { id: string }) => e.id === enseignant2Id)).toBe(true);

    const affectation = await request(app.getHttpServer()).post(`/seances/${cible.id}/remplacant`).set("Cookie", cookieDirection).send({ enseignantId: enseignant2Id }).expect(200);
    expect(affectation.body.remplacantId).toBe(enseignant2Id);
  });

  it("expose la charge des enseignants (direction uniquement)", async () => {
    const r = await request(app.getHttpServer()).get(`/enseignants/charge?semestreId=${semestreId}`).set("Cookie", cookieDirection).expect(200);
    const ligne = r.body.find((c: { enseignant: { id: string } }) => c.enseignant.id === enseignantId);
    expect(ligne.creneaux.length).toBeGreaterThan(0);
    expect(ligne.heuresHebdo).toBeGreaterThan(0);

    const cookieScol = await connexion(await creerPersonnel("Gestionnaire de scolarité"));
    await request(app.getHttpServer()).get("/enseignants/charge").set("Cookie", cookieScol).expect(403);
  });
});
