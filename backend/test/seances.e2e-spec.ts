import { INestApplication } from "@nestjs/common";
import { getDataSourceToken } from "@nestjs/typeorm";
import request from "supertest";
import type { DataSource, Repository } from "typeorm";
import { connexionScolarite } from "./utils/scolarite.js";
import { creerAppDeTest } from "./utils/creer-app.js";
import { PersonnelAdministratifEntity } from "../src/identity/entities/personnel-administratif.entity.js";
import { EnseignantEntity } from "../src/identity/entities/enseignant.entity.js";
import { UtilisateurEntity } from "../src/identity/entities/utilisateur.entity.js";
import { hacherMotDePasse } from "../src/auth/securite.js";
import { genererId } from "../src/common/util/id-generator.js";
import { numeroTest } from "./utils/numeros.js";
import { creerMaquette, supprimerMaquettes, type Maquette } from "./utils/maquette.js";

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

// Dates calculées par rapport à AUJOURD'HUI (jamais de date fixe : une séance passée non démarrée est « non
// assurée » et ne se modifie plus, un test daté dans une année passée échouerait silencieusement).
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
  const idsUtilisateurs: string[] = [];
  const idsSalles: string[] = [];
  let maquette: Maquette | undefined;
  const SUFFIXE = `E2E${Date.now()}`;
  const NOM_CLASSE = `L3 GL ${SUFFIXE}`;

  let cookieDirection: string;
  let classeId: string;
  let ueId: string;
  let salleAId: string;
  let salleBId: string;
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

    cookieDirection = await connexion(await creerPersonnel("Direction"));

    // Maquette du mémoire : classe de L3 d'un parcours, année avec le semestre S5 commençant AUJOURD'HUI, UE de S5
    // et son ECUE « Réseaux » (le semestre d'un créneau se lit dans l'UE de son ECUE).
    maquette = await creerMaquette(app, {
      direction: cookieDirection,
      scolarite: await sco(),
      suffixe: SUFFIXE,
      niveau: "L3",
      numeroSemestre: 5,
      dateDebut: DATE_DEBUT_SEMESTRE,
      dateFin: DATE_FIN_SEMESTRE,
      nomClasse: NOM_CLASSE,
      nomEcue: "Réseaux",
      volumeHoraire: 40,
    });
    ({ classeId, ueId, semestreAnneeId: semestreId } = maquette);

    const salleA = await request(app.getHttpServer()).post("/salles").set("Cookie", await sco()).send({ nom: `A101 ${SUFFIXE}`, capacite: 30, batiment: "A" }).expect(201);
    salleAId = salleA.body.id;
    const salleB = await request(app.getHttpServer()).post("/salles").set("Cookie", await sco()).send({ nom: `B101 ${SUFFIXE}`, capacite: 30, batiment: "B" }).expect(201);
    salleBId = salleB.body.id;
    idsSalles.push(salleAId, salleBId);

    const ens1 = await creerEnseignant();
    enseignantId = ens1.id;
    const ens2 = await creerEnseignant();
    enseignant2Id = ens2.id;
  });

  afterAll(async () => {
    // La suppression via l'API échouerait (contraintes RESTRICT en cascade) ; nettoyage direct en base.
    if (maquette) await supprimerMaquettes((sql, p) => dataSource.query(sql, p), [maquette]);
    if (idsSalles.length > 0) await dataSource.query('DELETE FROM "salles" WHERE "id" = ANY($1)', [idsSalles]);
    if (idsUtilisateurs.length > 0) await utilisateurs.delete(idsUtilisateurs);
    await app.close();
  });

  it("crée un créneau, refuse un créneau qui chevauche le même enseignant, accepte un jour différent", async () => {
    const creneau1 = await request(app.getHttpServer())
      .post("/creneaux")
      .set("Cookie", cookieDirection)
      .send({ jour: JOUR_1, heureDebut: "08:00", heureFin: "10:00", ueId, enseignantId, classeId })
      .expect(201);
    expect(creneau1.body.statut).toBe("brouillon");

    const conflit = await request(app.getHttpServer())
      .post("/creneaux")
      .set("Cookie", cookieDirection)
      .send({ jour: JOUR_1, heureDebut: "09:00", heureFin: "11:00", ueId, enseignantId, classeId: classeId })
      .expect(409);
    expect(conflit.body.code).toBe("CONFLIT");

    await request(app.getHttpServer())
      .post("/creneaux")
      .set("Cookie", cookieDirection)
      .send({ jour: JOUR_2, heureDebut: "08:00", heureFin: "10:00", ueId, enseignantId, classeId })
      .expect(201);
  });

  it("refuse la création d'un créneau à un rôle qui n'est pas direction", async () => {
    const cookie = await connexion(await creerPersonnel("Gestionnaire de scolarité"));
    await request(app.getHttpServer())
      .post("/creneaux")
      .set("Cookie", cookie)
      .send({ jour: JOUR_1, heureDebut: "14:00", heureFin: "16:00", ueId, enseignantId, classeId })
      .expect(403);
  });

  it("publie le semestre et matérialise les séances des deux créneaux", async () => {
    const publication = await request(app.getHttpServer()).post(`/semestres-annees/${semestreId}/publication`).set("Cookie", cookieDirection).expect(200);
    expect(publication.body.creneauxPublies).toBe(2);
    expect(publication.body.seancesCreees).toBeGreaterThan(0);

    const seances = await request(app.getHttpServer()).get(`/seances?semestreId=${semestreId}&du=${DATE_DEBUT_SEMESTRE}&au=${DATE_FIN_SEMESTRE}`).set("Cookie", cookieDirection).expect(200);
    expect(seances.body.length).toBe(publication.body.seancesCreees);

    // La publication est idempotente : rejouée, elle ne crée plus rien.
    const rejouee = await request(app.getHttpServer()).post(`/semestres-annees/${semestreId}/publication`).set("Cookie", cookieDirection).expect(200);
    expect(rejouee.body.seancesCreees).toBe(0);
  });

  it("passage d'année : les séances d'une autre année ne consomment pas le volume de l'année publiée", async () => {
    const [{ id: creneauId }] = (await dataSource.query(`SELECT "id" FROM "emplois_du_temps" WHERE "ueId" = $1 AND "classeId" = $2 ORDER BY "id" LIMIT 1`, [ueId, classeId])) as { id: string }[];
    const [{ debut }] = (await dataSource.query(`SELECT to_char("dateDebut", 'YYYY-MM-DD') AS debut FROM "annees_academiques" WHERE "id" = $1`, [maquette!.anneeId])) as { debut: string }[];
    // 30 séances de 2 h effectuées l'année précédente, sur le même créneau : 60 h, plus que les 40 h de l'ECUE.
    const anciennes = Array.from({ length: 30 }, (_, i) => ({ id: genererId("sea"), date: formatDate(ajouterJours(new Date(`${debut}T12:00:00`), -7 * (i + 1))) }));
    for (const s of anciennes) {
      await dataSource.query(`INSERT INTO "seances" ("id", "emploiDuTempsId", "date", "heureDebut", "heureFin", "statut") VALUES ($1, $2, $3, '08:00', '10:00', 'effectuee')`, [s.id, creneauId, s.date]);
    }
    try {
      // On retire les séances de cette année (encore sans présence ni fiche) : la publication doit les recréer toutes.
      const avant = (await dataSource.query(`SELECT "id" FROM "seances" WHERE "emploiDuTempsId" IN (SELECT "id" FROM "emplois_du_temps" WHERE "ueId" = $1) AND "date" >= $2`, [ueId, debut])) as { id: string }[];
      await dataSource.query(`DELETE FROM "seances" WHERE "id" = ANY($1)`, [avant.map((s) => s.id)]);
      const republiee = await request(app.getHttpServer()).post(`/semestres-annees/${semestreId}/publication`).set("Cookie", cookieDirection).expect(200);
      expect(republiee.body.seancesCreees).toBe(avant.length);
    } finally {
      await dataSource.query(`DELETE FROM "seances" WHERE "id" = ANY($1)`, [anciennes.map((s) => s.id)]);
    }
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

  it("ne propose plus de report de séance (retiré du modèle)", async () => {
    const liste = await request(app.getHttpServer()).get(`/seances?semestreId=${semestreId}&du=${DATE_DEBUT_SEMESTRE}&au=${DATE_FIN_SEMESTRE}`).set("Cookie", cookieDirection).expect(200);
    const seance = aVenir(liste.body);
    await request(app.getHttpServer()).post(`/seances/${seance.id}/report`).set("Cookie", cookieDirection).send({ date: DATE_FIN_SEMESTRE }).expect(404);
    const relue = await request(app.getHttpServer()).get(`/seances/${seance.id}`).set("Cookie", cookieDirection).expect(200);
    expect(relue.body.statut).toBe("prevue");
    expect(relue.body).not.toHaveProperty("reportDe");
  });

  it("annule une séance puis refuse une seconde annulation", async () => {
    const liste = await request(app.getHttpServer()).get(`/seances?semestreId=${semestreId}&du=${DATE_DEBUT_SEMESTRE}&au=${DATE_FIN_SEMESTRE}`).set("Cookie", cookieDirection).expect(200);
    const cible = aVenir(liste.body);
    const tracesAnnulation = async () =>
      (await dataSource.query(`SELECT 1 FROM "journal_actions" WHERE "action" = 'seance_annulee' AND "cible" LIKE $1`, [`Réseaux, ${NOM_CLASSE}, ${cible.date}%`])).length as number;
    const avant = await tracesAnnulation();

    await request(app.getHttpServer()).post(`/seances/${cible.id}/annulation`).set("Cookie", cookieDirection).expect(200);
    const echec = await request(app.getHttpServer()).post(`/seances/${cible.id}/annulation`).set("Cookie", cookieDirection).expect(400);
    expect(echec.body.code).toBe("INVALIDE");
    // Journal de tous les utilisateurs : l'annulation réussie est tracée une seule fois (le refus n'écrit rien).
    expect(await tracesAnnulation()).toBe(avant + 1);
    const [derniere] = await dataSource.query(`SELECT "auteur" FROM "journal_actions" WHERE "action" = 'seance_annulee' ORDER BY "date" DESC LIMIT 1`);
    expect(derniere.auteur).toContain("Direction");
  });

  it("donne à la séance la salle de sa classe, sans changement de salle ni remplaçant", async () => {
    const liste = await request(app.getHttpServer()).get(`/seances?semestreId=${semestreId}&du=${DATE_DEBUT_SEMESTRE}&au=${DATE_FIN_SEMESTRE}`).set("Cookie", cookieDirection).expect(200);
    const cible = aVenir(liste.body);
    const relue = await request(app.getHttpServer()).get(`/seances/${cible.id}`).set("Cookie", cookieDirection).expect(200);
    expect(relue.body.salle).toMatchObject({ id: maquette!.salleId });
    expect(relue.body).not.toHaveProperty("remplacant");

    await request(app.getHttpServer()).post(`/seances/${cible.id}/salle`).set("Cookie", cookieDirection).send({ salleId: salleBId }).expect(404);
    await request(app.getHttpServer()).get(`/seances/${cible.id}/remplacants`).set("Cookie", cookieDirection).expect(404);
    await request(app.getHttpServer()).post(`/seances/${cible.id}/remplacant`).set("Cookie", cookieDirection).send({ enseignantId: enseignant2Id }).expect(404);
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
