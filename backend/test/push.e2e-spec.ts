import { INestApplication } from "@nestjs/common";
import { getDataSourceToken } from "@nestjs/typeorm";
import request from "supertest";
import type { DataSource } from "typeorm";
import type { ExpoPushMessage, ExpoPushTicket } from "expo-server-sdk";
import { creerAppDeTest } from "./utils/creer-app.js";
import { numeroTest } from "./utils/numeros.js";
import { PersonnelAdministratifEntity } from "../src/identity/entities/personnel-administratif.entity.js";
import { EnseignantEntity } from "../src/identity/entities/enseignant.entity.js";
import { EtudiantEntity } from "../src/identity/entities/etudiant.entity.js";
import { JetonPushEntity } from "../src/push/entities/jeton-push.entity.js";
import { TRANSPORT_PUSH, type TransportPush } from "../src/push/push.service.js";
import { RappelsService } from "../src/push/rappels.service.js";
import { hacherMotDePasse } from "../src/auth/securite.js";
import { genererId } from "../src/common/util/id-generator.js";

/** Faux transport : enregistre les messages au lieu de joindre Expo, et répond avec les tickets demandés. */
class TransportEnregistreur implements TransportPush {
  envoyes: ExpoPushMessage[] = [];
  ticketPour: (to: string) => ExpoPushTicket = () => ({ status: "ok", id: genererId("tic") });
  async envoyer(messages: ExpoPushMessage[]): Promise<ExpoPushTicket[]> {
    this.envoyes.push(...messages);
    return messages.map((m) => this.ticketPour(m.to as string));
  }
  pour(jeton: string) {
    return this.envoyes.filter((m) => m.to === jeton);
  }
}

function formatDate(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
function decaler(jours: number): string {
  const d = new Date();
  d.setDate(d.getDate() + jours);
  return formatDate(d);
}
const attendre = async (condition: () => boolean | Promise<boolean>, delai = 5000) => {
  const fin = Date.now() + delai;
  while (!(await condition())) {
    if (Date.now() > fin) throw new Error("Condition non atteinte à temps.");
    await new Promise((r) => setTimeout(r, 50));
  }
};

describe("Notifications push (e2e)", () => {
  let app: INestApplication;
  let dataSource: DataSource;
  const transport = new TransportEnregistreur();
  const x = Math.random().toString(36).slice(2, 8);
  const ids: Record<string, string[]> = { utilisateurs: [], departements: [], classes: [], salles: [], ues: [], annees: [], semestres: [] };
  let dir: string;
  let enseignant: { id: string; identifiant: string };
  let etudiant: { id: string; identifiant: string };
  let jetonEtudiant: string;
  let jetonEnseignant: string;
  let jwtEtudiant: string;
  let seanceIds: string[] = [];
  const JETON_ETU = `ExponentPushToken[etu${x}]`;
  const JETON_ENS = `ExponentPushToken[ens${x}]`;

  const http = () => request(app.getHttpServer());
  async function compte(entite: typeof PersonnelAdministratifEntity | typeof EnseignantEntity | typeof EtudiantEntity, extra: Record<string, unknown>) {
    const identifiant = `e2e_push_${String(extra.prefixe)}_${x}`;
    delete extra.prefixe;
    const u = dataSource.manager.create(entite as typeof EtudiantEntity, {
      id: genererId("usr"),
      identifiant,
      nom: "Test",
      prenom: x,
      contact: numeroTest(),
      statutCompte: "actif",
      motDePasseHash: await hacherMotDePasse("Azerty12"),
      ...extra,
    } as never);
    await dataSource.manager.save(u);
    ids.utilisateurs.push(u.id);
    return { id: u.id, identifiant };
  }
  async function connexionMobile(identifiant: string): Promise<string> {
    const r = await http().post("/auth/connexion").send({ identifiant, motDePasse: "Azerty12", client: "mobile" }).expect(200);
    return r.body.token as string;
  }
  async function connexionWeb(identifiant: string): Promise<string> {
    const r = await http().post("/auth/connexion").send({ identifiant, motDePasse: "Azerty12" }).expect(200);
    const c = r.headers["set-cookie"];
    return (Array.isArray(c) ? c[0] : c) as string;
  }

  beforeAll(async () => {
    app = await creerAppDeTest((m) => m.overrideProvider(TRANSPORT_PUSH).useValue(transport));
    dataSource = app.get<DataSource>(getDataSourceToken());

    dir = await connexionWeb((await compte(PersonnelAdministratifEntity, { prefixe: "dir", fonction: "Direction" })).identifiant);
    const sco = await connexionWeb((await compte(PersonnelAdministratifEntity, { prefixe: "sco", fonction: "Gestionnaire de scolarité" })).identifiant);
    enseignant = await compte(EnseignantEntity, { prefixe: "ens", matricule: `ENS-P${x}`, specialite: "Info" });
    etudiant = await compte(EtudiantEntity, { prefixe: "etu", matricule: `ETU-P${x}`, dateNaissance: "2004-02-02" });

    const ref = (await http().get("/referentiel").set("Cookie", dir).expect(200)).body;
    let anneeId = ref.anneeCouranteId as string | null;
    if (!anneeId) {
      anneeId = (await http().post("/annees").set("Cookie", dir).send({ libelle: `Push ${x}`, dateDebut: decaler(-30), dateFin: decaler(120) }).expect(201)).body.id as string;
      ids.annees.push(anneeId);
    }
    const departementId = (await http().post("/departements").set("Cookie", dir).send({ nom: `Push département ${x}` }).expect(201)).body.id;
    ids.departements.push(departementId);
    const classeId = (await http().post("/classes").set("Cookie", dir).send({ codeMatricule: "LC", nom: `Push classe ${x}`, filiere: "GL", niveau: "L1", departementId }).expect(201)).body.id;
    ids.classes.push(classeId);
    const salleId = (await http().post("/salles").set("Cookie", dir).send({ nom: `Push salle ${x}`, capacite: 20, batiment: "P" }).expect(201)).body.id;
    const autreSalleId = (await http().post("/salles").set("Cookie", dir).send({ nom: `Push salle bis ${x}`, capacite: 20, batiment: "P" }).expect(201)).body.id;
    ids.salles.push(salleId, autreSalleId);
    const ueId = (await http().post("/ues").set("Cookie", dir).send({ nom: `Push UE ${x}`, volumeHoraire: 20, semestreLmd: 1, departementId, titulaireId: enseignant.id }).expect(201)).body.id;
    ids.ues.push(ueId);
    const semestreId = (await http().post("/semestres").set("Cookie", dir).send({ anneeId, libelle: `Push S ${x}`, cycle: "licence", ordre: 1, dateDebut: decaler(1), dateFin: decaler(40) }).expect(201)).body.id;
    ids.semestres.push(semestreId);
    await http().post("/inscriptions").set("Cookie", sco).send({ etudiantId: etudiant.id, classeId, anneeId, dateInscription: decaler(0) }).expect(201);
    for (const jour of ["lundi", "mardi", "mercredi", "jeudi", "vendredi"]) {
      await http().post("/creneaux").set("Cookie", dir).send({ jour, heureDebut: "07:00", heureFin: "08:00", ueId, enseignantId: enseignant.id, classeId, salleId, semestreId }).expect(201);
    }
    await http().post(`/semestres/${semestreId}/publication`).set("Cookie", dir).expect(200);
    const seances = (await http().get(`/seances?semestreId=${semestreId}&du=${decaler(1)}&au=${decaler(40)}`).set("Cookie", dir).expect(200)).body as { id: string }[];
    seanceIds = seances.map((s) => s.id);
    expect(seanceIds.length).toBeGreaterThan(4);

    jwtEtudiant = await connexionMobile(etudiant.identifiant);
    const jwtEnseignant = await connexionMobile(enseignant.identifiant);
    jetonEtudiant = JETON_ETU;
    jetonEnseignant = JETON_ENS;
    await http().post("/notifications/push-token").set("Authorization", `Bearer ${jwtEtudiant}`).send({ jeton: jetonEtudiant, plateforme: "android" }).expect(204);
    await http().post("/notifications/push-token").set("Authorization", `Bearer ${jwtEnseignant}`).send({ jeton: jetonEnseignant, plateforme: "ios" }).expect(204);
  });

  afterAll(async () => {
    const q = (sql: string, liste: string[]) => (liste.length ? dataSource.query(sql, [liste]) : Promise.resolve());
    await q(`DELETE FROM "seances" WHERE "emploiDuTempsId" IN (SELECT "id" FROM "emplois_du_temps" WHERE "ueId" = ANY($1))`, ids.ues);
    await q(`DELETE FROM "emplois_du_temps" WHERE "ueId" = ANY($1)`, ids.ues);
    await q(`DELETE FROM "inscriptions" WHERE "etudiantId" = ANY($1)`, ids.utilisateurs);
    await q(`DELETE FROM "ues" WHERE "id" = ANY($1)`, ids.ues);
    await q(`DELETE FROM "classes" WHERE "id" = ANY($1)`, ids.classes);
    await q(`DELETE FROM "salles" WHERE "id" = ANY($1)`, ids.salles);
    await q(`DELETE FROM "semestres" WHERE "id" = ANY($1)`, ids.semestres);
    await q(`DELETE FROM "annees_academiques" WHERE "id" = ANY($1)`, ids.annees);
    await q(`DELETE FROM "departements" WHERE "id" = ANY($1)`, ids.departements);
    await q(`DELETE FROM "utilisateurs" WHERE "id" = ANY($1)`, ids.utilisateurs);
    await app.close();
  });

  it("enregistre le jeton d'un téléphone, refuse un jeton mal formé et le personnel administratif", async () => {
    expect(await dataSource.getRepository(JetonPushEntity).count({ where: { utilisateurId: etudiant.id } })).toBe(1);
    await http().post("/notifications/push-token").set("Authorization", `Bearer ${jwtEtudiant}`).send({ jeton: "pas-un-jeton", plateforme: "android" }).expect(400);
    await http().post("/notifications/push-token").set("Authorization", `Bearer ${jwtEtudiant}`).send({ jeton: jetonEtudiant, plateforme: "windows" }).expect(400);
    await http().post("/notifications/push-token").set("Cookie", dir).send({ jeton: `ExponentPushToken[dir${x}]`, plateforme: "android" }).expect(403);
    // Ré-enregistrer le même téléphone ne crée pas de doublon.
    await http().post("/notifications/push-token").set("Authorization", `Bearer ${jwtEtudiant}`).send({ jeton: jetonEtudiant, plateforme: "android" }).expect(204);
    expect(await dataSource.getRepository(JetonPushEntity).count({ where: { jeton: jetonEtudiant } })).toBe(1);
  });

  it("prévient la classe et l'enseignant quand une séance est annulée", async () => {
    await http().post(`/seances/${seanceIds[0]}/annulation`).set("Cookie", dir).expect(200);
    await attendre(() => transport.pour(jetonEtudiant).some((m) => (m.data as { type?: string }).type === "SEANCE_ANNULEE"));
    const etu = transport.pour(jetonEtudiant).find((m) => (m.data as { type?: string }).type === "SEANCE_ANNULEE")!;
    expect(etu.title).toBe("Séance annulée");
    expect(etu.body).toContain(`Push UE ${x}`);
    expect(etu.data).toMatchObject({ lien: "/etudiant/emploi-du-temps" });
    await attendre(() => transport.pour(jetonEnseignant).some((m) => (m.data as { type?: string }).type === "SEANCE_ANNULEE"));
    const ens = transport.pour(jetonEnseignant).find((m) => (m.data as { type?: string }).type === "SEANCE_ANNULEE")!;
    expect(ens.data).toMatchObject({ lien: `/enseignant/seances/${seanceIds[0]}` });
  });

  it("annonce un report avec la nouvelle date, et un changement de salle", async () => {
    // Un samedi : la classe n'a cours que du lundi au vendredi, le créneau y est libre.
    let samedi = 2;
    while (new Date(`${decaler(samedi)}T12:00:00`).getDay() !== 6) samedi++;
    const nouvelle = (await http().post(`/seances/${seanceIds[1]}/report`).set("Cookie", dir).send({ date: decaler(samedi) }).expect(201)).body;
    const typeDe = (m: ExpoPushMessage) => (m.data as { type?: string }).type;
    await attendre(() => transport.pour(jetonEtudiant).some((m) => typeDe(m) === "SEANCE_REPORTEE") && transport.pour(jetonEnseignant).some((m) => typeDe(m) === "SEANCE_REPORTEE"));
    const report = transport.pour(jetonEnseignant).find((m) => typeDe(m) === "SEANCE_REPORTEE")!;
    expect(report.body).toContain("est reportée au samedi");
    expect(report.data).toMatchObject({ lien: `/enseignant/seances/${nouvelle.id}` });

    const avant = transport.envoyes.length;
    const salles = (await http().get("/referentiel").set("Cookie", dir).expect(200)).body.salles as { id: string; nom: string }[];
    const bis = salles.find((s) => s.nom === `Push salle bis ${x}`)!;
    await http().post(`/seances/${seanceIds[2]}/salle`).set("Cookie", dir).send({ salleId: bis.id }).expect(200);
    await attendre(() => transport.envoyes.slice(avant).some((m) => m.to === jetonEtudiant && (m.data as { type?: string }).type === "SALLE_CHANGEE"));
    const salle = transport.envoyes.slice(avant).find((m) => m.to === jetonEtudiant && (m.data as { type?: string }).type === "SALLE_CHANGEE")!;
    expect(salle.body).toContain(`Push salle bis ${x}`);
  });

  it("rappelle une séance qui commence dans une vingtaine de minutes (une seule fois) et suit la lecture", async () => {
    const hhmm = (d: Date) => `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
    const debut = new Date(Date.now() + 20 * 60_000);
    const seanceId = seanceIds[seanceIds.length - 1];
    await dataSource.query(`UPDATE "seances" SET "date" = $1, "heureDebut" = $2, "heureFin" = '23:59', "statut" = 'prevue' WHERE "id" = $3`, [formatDate(debut), hhmm(debut), seanceId]);

    const rappels = app.get(RappelsService);
    const typeDe = (m: ExpoPushMessage) => (m.data as { type?: string }).type;
    await rappels.rappeler();
    await attendre(() => transport.pour(jetonEnseignant).some((m) => typeDe(m) === "RAPPEL_SEANCE") && transport.pour(jetonEtudiant).some((m) => typeDe(m) === "RAPPEL_SEANCE"));
    const rappel = transport.pour(jetonEtudiant).find((m) => typeDe(m) === "RAPPEL_SEANCE")!;
    expect(rappel.title).toMatch(/^Prochain cours dans \d+ min$/);
    expect(rappel.body).toContain(`Push UE ${x}`);

    // Les minutes suivantes ne le répètent pas : même clé d'avis.
    const avant = transport.envoyes.filter((m) => typeDe(m) === "RAPPEL_SEANCE").length;
    await rappels.rappeler();
    await new Promise((r) => setTimeout(r, 300));
    expect(transport.envoyes.filter((m) => typeDe(m) === "RAPPEL_SEANCE").length).toBe(avant);

    // L'avis est dans la liste de l'étudiant, non lu, puis lu une fois l'écran ouvert.
    const liste = async () => (await http().get("/notifications").set("Authorization", `Bearer ${jwtEtudiant}`).expect(200)).body as { titre?: string; lue: boolean }[];
    expect((await liste()).find((n) => n.titre?.startsWith("Prochain cours"))).toMatchObject({ lue: false });
    await http().post("/notifications/lues").set("Authorization", `Bearer ${jwtEtudiant}`).expect(204);
    expect((await liste()).find((n) => n.titre?.startsWith("Prochain cours"))).toMatchObject({ lue: true });
  });

  it("supprime un jeton qu'Expo déclare inconnu (application désinstallée)", async () => {
    transport.ticketPour = (to) => (to === jetonEnseignant ? { status: "error", message: "inconnu", details: { error: "DeviceNotRegistered" } } : { status: "ok", id: genererId("tic") });
    await http().post(`/seances/${seanceIds[3]}/annulation`).set("Cookie", dir).expect(200);
    await attendre(async () => (await dataSource.getRepository(JetonPushEntity).count({ where: { jeton: jetonEnseignant } })) === 0);
    transport.ticketPour = () => ({ status: "ok", id: genererId("tic") });
  });

  it("ne prévient plus un téléphone dont la session est fermée (déconnexion)", async () => {
    await http().post("/auth/deconnexion").set("Authorization", `Bearer ${jwtEtudiant}`).expect(200);
    expect(await dataSource.getRepository(JetonPushEntity).count({ where: { jeton: jetonEtudiant } })).toBe(0);
    const avant = transport.pour(jetonEtudiant).length;
    await http().post(`/seances/${seanceIds[4]}/annulation`).set("Cookie", dir).expect(200);
    await new Promise((r) => setTimeout(r, 500));
    expect(transport.pour(jetonEtudiant).length).toBe(avant);
  });
});
