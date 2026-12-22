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

// Un semestre commencé il y a deux semaines : le créneau a déjà eu des séances quand l'enseignant change.
const AUJOURDHUI = new Date();
const DEBUT = formatDate(ajouterJours(AUJOURDHUI, -14));
const FIN = formatDate(ajouterJours(AUJOURDHUI, 40));
const DEMAIN = formatDate(ajouterJours(AUJOURDHUI, 1));
const JOUR_PASSE = (() => {
  const d = ajouterJours(AUJOURDHUI, -7);
  return d.getDay() === 0 ? ajouterJours(d, 1) : d;
})();
const JOUR = JOURS_FR[JOUR_PASSE.getDay()];

type SeanceVue = { id: string; date: string; enseignant: { id: string }; emploiDuTempsId: string };

describe("Affectation des enseignants : changement, retrait, suppression (e2e)", () => {
  let app: INestApplication;

  // Classes et salles : créées par la division de la scolarité et des examens (RG14).
  let cookieSco: string | undefined;
  const sco = async () => (cookieSco ??= await connexionScolarite(app));
  let dataSource: DataSource;
  let utilisateurs: Repository<UtilisateurEntity>;
  const idsUtilisateurs: string[] = [];
  let cookie: string;
  let departementId: string;
  let ueId: string;
  let anneeId: string;
  let semestreId: string;
  let ancien: string;
  let nouveau: string;
  let troisieme: string;

  const http = () => request(app.getHttpServer());

  async function creerEnseignant(): Promise<string> {
    const identifiant = `e2e_aff_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const e = utilisateurs.manager.create(EnseignantEntity, {
      id: genererId("usr"),
      identifiant,
      nom: "Enseignant",
      prenom: identifiant.slice(-4),
      contact: numeroTest(),
      matricule: identifiant,
      specialite: "Info",
      statutCompte: "actif",
      motDePasseHash: await hacherMotDePasse("Azerty12"),
    });
    await utilisateurs.manager.save(e);
    idsUtilisateurs.push(e.id);
    return e.id;
  }

  async function seances(): Promise<SeanceVue[]> {
    const r = await http().get(`/seances?du=${DEBUT}&au=${FIN}&ueId=${ueId}`).set("Cookie", cookie).expect(200);
    return r.body as SeanceVue[];
  }

  beforeAll(async () => {
    app = await creerAppDeTest();
    dataSource = app.get<DataSource>(getDataSourceToken());
    utilisateurs = dataSource.getRepository(UtilisateurEntity);

    const direction = utilisateurs.manager.create(PersonnelAdministratifEntity, {
      id: genererId("usr"),
      identifiant: `e2e_aff_direction_${Date.now()}`,
      nom: "Test",
      prenom: "Direction",
      contact: numeroTest(),
      fonction: "Direction",
      statutCompte: "actif",
      motDePasseHash: await hacherMotDePasse("Azerty12"),
    });
    await utilisateurs.manager.save(direction);
    idsUtilisateurs.push(direction.id);
    const r = await http().post("/auth/connexion").send({ identifiant: direction.identifiant, motDePasse: "Azerty12" }).expect(200);
    const c = r.headers["set-cookie"];
    cookie = (Array.isArray(c) ? c[0] : c) as string;

    ancien = await creerEnseignant();
    nouveau = await creerEnseignant();
    troisieme = await creerEnseignant();

    departementId = (await http().post("/departements").set("Cookie", cookie).send({ nom: "Info", code: `AFF-${Date.now()}` }).expect(201)).body.id;
    const classeId = (await http().post("/classes").set("Cookie", await sco()).send({ codeMatricule: "LC", nom: "L2 AFF", filiere: "GL", niveau: "L2", departementId }).expect(201)).body.id;
    ueId = (await http().post("/ues").set("Cookie", cookie).send({ nom: "Algorithmique", code: `ALG-${Date.now()}`, volumeHoraire: 40, semestreLmd: 3, departementId, titulaireId: ancien }).expect(201)).body.id;
    const salleId = (await http().post("/salles").set("Cookie", await sco()).send({ nom: `S-${Date.now()}`, capacite: 30, batiment: "A" }).expect(201)).body.id;
    anneeId = (await http().post("/annees").set("Cookie", cookie).send({ libelle: `Aff-${Date.now()}`, dateDebut: DEBUT, dateFin: FIN }).expect(201)).body.id;
    semestreId = (await http().post("/semestres").set("Cookie", cookie).send({ anneeId, libelle: "S1-aff", cycle: "licence", ordre: 1, dateDebut: DEBUT, dateFin: FIN }).expect(201)).body.id;

    await http().post("/creneaux").set("Cookie", cookie).send({ jour: JOUR, heureDebut: "08:00", heureFin: "10:00", ueId, enseignantId: ancien, classeId, salleId, semestreId }).expect(201);
    await http().post(`/semestres/${semestreId}/publication`).set("Cookie", cookie).expect(200);
  });

  afterAll(async () => {
    await dataSource.query('DELETE FROM "seances"');
    await dataSource.query('DELETE FROM "emplois_du_temps"');
    await dataSource.query('DELETE FROM "chapitres"');
    await dataSource.query('DELETE FROM "ues"');
    await dataSource.query('DELETE FROM "classes"');
    await dataSource.query('DELETE FROM "semestres"');
    await dataSource.query('DELETE FROM "annees_academiques"');
    await dataSource.query('DELETE FROM "salles"');
    await dataSource.getRepository(DepartementEntity).delete({ id: departementId });
    await utilisateurs.delete(idsUtilisateurs);
    await app.close();
  });

  it("refuse un changement qui prendrait effet aujourd'hui ou dans le passé", async () => {
    await http().post(`/enseignants/${ancien}/transfert`).set("Cookie", cookie).send({ remplacantId: nouveau, anneeId, aPartirDu: formatDate(AUJOURDHUI) }).expect(400);
  });

  it("change d'enseignant pour l'année : le passé reste à l'ancien, l'avenir passe au nouveau", async () => {
    const avant = await seances();
    expect(avant.some((s) => s.date < DEMAIN)).toBe(true);

    const r = await http().post(`/enseignants/${ancien}/transfert`).set("Cookie", cookie).send({ remplacantId: nouveau, anneeId, aPartirDu: DEMAIN, devenirTitulaire: true }).expect(200);
    expect(r.body.creneaux).toBe(1);
    expect(r.body.uesTitulaire).toBe(1);

    const apres = await seances();
    expect(apres).toHaveLength(avant.length);
    for (const s of apres) expect(s.enseignant.id).toBe(s.date < DEMAIN ? ancien : nouveau);
    // Les séances gardent leur identité : seul leur créneau change.
    expect(new Set(apres.map((s) => s.id))).toEqual(new Set(avant.map((s) => s.id)));

    const creneaux = (await http().get(`/creneaux?semestreId=${semestreId}`).set("Cookie", cookie).expect(200)).body as { enseignantId: string; valableDu: string | null; valableAu: string | null }[];
    expect(creneaux.find((c) => c.enseignantId === ancien)?.valableAu).toBe(formatDate(AUJOURDHUI));
    expect(creneaux.find((c) => c.enseignantId === nouveau)?.valableDu).toBe(DEMAIN);

    const ue = (await http().get("/referentiel").set("Cookie", cookie).expect(200)).body.ues.find((u: { id: string }) => u.id === ueId);
    expect(ue.titulaireId).toBe(nouveau);
  });

  it("republier le semestre ne recrée aucune séance en double", async () => {
    const r = await http().post(`/semestres/${semestreId}/publication`).set("Cookie", cookie).expect(200);
    expect(r.body.seancesCreees).toBe(0);
  });

  it("refuse le retrait sans successeur d'un enseignant qui a encore des cours à venir", async () => {
    await http().post(`/enseignants/${nouveau}/retrait`).set("Cookie", cookie).send({ aPartirDu: DEMAIN }).expect(409);
  });

  it("retire un enseignant : ses cours passent au successeur et son compte est suspendu", async () => {
    await http().post(`/enseignants/${nouveau}/retrait`).set("Cookie", cookie).send({ remplacantId: troisieme, aPartirDu: DEMAIN }).expect(200);
    for (const s of await seances()) expect(s.enseignant.id).toBe(s.date < DEMAIN ? ancien : troisieme);
    const compte = await utilisateurs.findOneByOrFail({ id: nouveau });
    expect(compte.statutCompte).toBe("suspendu");
  });

  it("ne supprime définitivement qu'un compte sans historique", async () => {
    await http().delete(`/enseignants/${ancien}`).set("Cookie", cookie).expect(409);
    const vierge = await creerEnseignant();
    await http().delete(`/enseignants/${vierge}`).set("Cookie", cookie).expect(204);
    expect(await utilisateurs.findOneBy({ id: vierge })).toBeNull();
  });
});
