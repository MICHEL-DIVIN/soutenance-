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
import { TRANSPORT_PUSH, type TransportPush } from "../src/push/push.service.js";
import { AvisPushService } from "../src/push/avis-push.service.js";
import { hacherMotDePasse } from "../src/auth/securite.js";
import { genererId } from "../src/common/util/id-generator.js";

/**
 * Fonctions inspirées des plateformes de vie scolaire, ajoutées sans toucher aux règles métier : photo d'identité
 * de la fiche étudiant (Scolarité), alerte de connexion depuis un nouvel appareil, rappels du soir (fiche à
 * rédiger, absence à justifier) et adoption de l'application par classe.
 */
class TransportEnregistreur implements TransportPush {
  envoyes: ExpoPushMessage[] = [];
  async envoyer(messages: ExpoPushMessage[]): Promise<ExpoPushTicket[]> {
    this.envoyes.push(...messages);
    return messages.map(() => ({ status: "ok", id: genererId("tic") }));
  }
  de(jeton: string, type: string) {
    return this.envoyes.filter((m) => m.to === jeton && (m.data as { type?: string }).type === type);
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
const attendre = async (condition: () => boolean, delai = 5000) => {
  const fin = Date.now() + delai;
  while (!condition()) {
    if (Date.now() > fin) throw new Error("Condition non atteinte à temps.");
    await new Promise((r) => setTimeout(r, 50));
  }
};

const CHROME_WINDOWS = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
const FIREFOX_LINUX = "Mozilla/5.0 (X11; Linux x86_64; rv:133.0) Gecko/20100101 Firefox/133.0";
/** En-tête PNG valide : le type réel est lu dans les premiers octets. */
const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(64, 1)]);

describe("Vie scolaire : photo, nouvel appareil, rappels du soir, adoption (e2e)", () => {
  let app: INestApplication;
  let dataSource: DataSource;
  const transport = new TransportEnregistreur();
  const x = Math.random().toString(36).slice(2, 8);
  const ids: Record<string, string[]> = { utilisateurs: [], cycles: [], filieres: [], parcours: [], classes: [], salles: [], unites: [], ues: [], annees: [], semestresAnnees: [] };
  let dir: string;
  let sco: string;
  let etudiant: { id: string; identifiant: string };
  let delegue: { id: string; identifiant: string };
  let enseignant: { id: string; identifiant: string };
  let autreEnseignant: { id: string; identifiant: string };
  let jwtEtudiant: string;
  let classeId: string;
  let seanceIds: string[] = [];
  const JETON_ETU = `ExponentPushToken[vsetu${x}]`;
  const JETON_DEL = `ExponentPushToken[vsdel${x}]`;

  const http = () => request(app.getHttpServer());
  async function compte(entite: typeof PersonnelAdministratifEntity | typeof EnseignantEntity | typeof EtudiantEntity, prefixe: string, extra: Record<string, unknown>) {
    const identifiant = `e2e_vs_${prefixe}_${x}`;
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
  async function connexionWeb(identifiant: string, userAgent?: string): Promise<string> {
    const r = await http().post("/auth/connexion").set("User-Agent", userAgent ?? "e2e").send({ identifiant, motDePasse: "Azerty12" }).expect(200);
    const c = r.headers["set-cookie"];
    return (Array.isArray(c) ? c[0] : c) as string;
  }
  async function connexionMobile(identifiant: string, identifiantAppareil: string): Promise<string> {
    const r = await http()
      .post("/auth/connexion")
      .send({ identifiant, motDePasse: "Azerty12", client: "mobile", identifiantAppareil, appareilDecrit: "Téléphone de test · Android 14" })
      .expect(200);
    return r.body.token as string;
  }

  beforeAll(async () => {
    app = await creerAppDeTest((m) => m.overrideProvider(TRANSPORT_PUSH).useValue(transport));
    dataSource = app.get<DataSource>(getDataSourceToken());

    dir = await connexionWeb((await compte(PersonnelAdministratifEntity, "dir", { fonction: "Direction" })).identifiant);
    sco = await connexionWeb((await compte(PersonnelAdministratifEntity, "sco", { fonction: "Gestionnaire de scolarité" })).identifiant);
    enseignant = await compte(EnseignantEntity, "ens", { matricule: `ENS-V${x}`, specialite: "Info" });
    autreEnseignant = await compte(EnseignantEntity, "ens2", { matricule: `ENS-W${x}`, specialite: "Maths" });
    etudiant = await compte(EtudiantEntity, "etu", { matricule: `ETU-V${x}`, dateNaissance: "2004-02-02" });
    delegue = await compte(EtudiantEntity, "del", { matricule: `ETU-D${x}`, dateNaissance: "2003-03-03" });

    const ref = (await http().get("/referentiel").set("Cookie", dir).expect(200)).body;
    let anneeId = ref.anneeCouranteId as string | null;
    if (!anneeId) {
      anneeId = (await http().post("/annees").set("Cookie", dir).send({ libelle: `VS ${x}`, dateDebut: decaler(-30), dateFin: decaler(120) }).expect(201)).body.id as string;
      ids.annees.push(anneeId);
    }
    // Structure (modèle du CFI) : cycle, filière, parcours du cycle, semestre S1 de la Licence 1, classe ouverte pour l'année.
    const cycleId = (await http().post("/cycles").set("Cookie", dir).send({ nom: `VS cycle ${x}`, code: `VSC${x}`, nbAnnees: 3 }).expect(201)).body.id;
    ids.cycles.push(cycleId);
    const filiereId = (await http().post("/filieres").set("Cookie", dir).send({ nom: `VS filière ${x}`, code: `VS-${x}` }).expect(201)).body.id;
    ids.filieres.push(filiereId);
    const parcoursId = (await http().post("/parcours").set("Cookie", dir).send({ nom: "Tronc commun", code: `VSP${x}`, troncCommun: true, filiereId, cycleId }).expect(201)).body.id as string;
    ids.parcours.push(parcoursId);
    const s1 = (await http().post("/semestres").set("Cookie", dir).send({ filiereId, cycleId, niveauId: "niv_L1", parcoursId, numero: 1 }).expect(201)).body.id as string;
    const salleId = (await http().post("/salles").set("Cookie", sco).send({ nom: `VS salle ${x}`, capacite: 20 }).expect(201)).body.id;
    ids.salles.push(salleId);
    classeId = (await http().post("/classes").set("Cookie", sco).send({ codeMatricule: "LC", nom: `VS classe ${x}`, filiereId, cycleId, parcoursId, niveauId: "niv_L1" }).expect(201)).body.id;
    ids.classes.push(classeId);
    await http().post("/classes-annees").set("Cookie", sco).send({ classeId, anneeId, salleId }).expect(201);
    // Semestre S1 daté dans l'année.
    const cree = (await http().post(`/annees/${anneeId}/semestres`).set("Cookie", dir).send({ semestreId: s1, dateDebut: decaler(1), dateFin: decaler(40) }).expect(201)).body;
    const semestreAnnee = { id: cree.id as string, semestreId: s1, dateDebut: decaler(1), dateFin: decaler(40) };
    ids.semestresAnnees.push(cree.id);
    // RG3 : l'UE est rattachée à son semestre et ouverte pour l'année ; l'ECUE se déroule dans le semestre de son UE.
    const uniteId = (await http().post("/unites").set("Cookie", dir).send({ parcoursId, anneeId, semestreId: semestreAnnee.semestreId, code: `VS-UE-${x}`, nom: `VS UE ${x}` }).expect(201)).body.id;
    ids.unites.push(uniteId);
    const ueId = (await http().post("/ues").set("Cookie", dir).send({ uniteId, code: `VS-${x}`, nom: `VS ECUE ${x}`, volumeHoraire: 20, titulaireId: enseignant.id }).expect(201)).body.id;
    ids.ues.push(ueId);
    let inscriptionDelegueId = "";
    for (const e of [etudiant, delegue]) {
      const inscription = await http().post("/inscriptions").set("Cookie", sco).send({ etudiantId: e.id, classeId, anneeId, dateInscription: decaler(0) }).expect(201);
      if (e === delegue) inscriptionDelegueId = inscription.body.id;
    }
    // Le mandat est rattaché à l'étudiant élu ; son inscription de l'année donne la classe (ancien champ inscriptionId accepté).
    await http().post("/bureaux").set("Cookie", sco).send({ inscriptionId: inscriptionDelegueId, role: "delegue", dateElection: decaler(0) }).expect(201);
    for (const jour of ["lundi", "mardi", "mercredi", "jeudi", "vendredi"]) {
      await http().post("/creneaux").set("Cookie", dir).send({ jour, heureDebut: "07:00", heureFin: "08:00", ueId, enseignantId: enseignant.id, classeId }).expect(201);
    }
    await http().post(`/semestres-annees/${semestreAnnee.id}/publication`).set("Cookie", dir).expect(200);
    const seancesPubliees = (await http().get(`/seances?du=${decaler(1)}&au=${decaler(40)}`).set("Cookie", dir).expect(200)).body as { id: string; enseignant: { id: string } }[];
    seanceIds = seancesPubliees.filter((s) => s.enseignant.id === enseignant.id).map((s) => s.id);
    expect(seanceIds.length).toBeGreaterThan(2);

    jwtEtudiant = await connexionMobile(etudiant.identifiant, `app-etu-${x}`);
    const jwtDelegue = await connexionMobile(delegue.identifiant, `app-del-${x}`);
    await http().post("/notifications/push-token").set("Authorization", `Bearer ${jwtEtudiant}`).send({ jeton: JETON_ETU, plateforme: "android" }).expect(204);
    await http().post("/notifications/push-token").set("Authorization", `Bearer ${jwtDelegue}`).send({ jeton: JETON_DEL, plateforme: "android" }).expect(204);
  });

  afterAll(async () => {
    const q = (sql: string, liste: string[]) => (liste.length ? dataSource.query(sql, [liste]) : Promise.resolve());
    await q(`DELETE FROM "presences" WHERE "etudiantId" = ANY($1)`, ids.utilisateurs);
    await q(`DELETE FROM "seances" WHERE "emploiDuTempsId" IN (SELECT "id" FROM "emplois_du_temps" WHERE "ueId" = ANY($1))`, ids.ues);
    await q(`DELETE FROM "emplois_du_temps" WHERE "ueId" = ANY($1)`, ids.ues);
    await q(`DELETE FROM "bureaux_de_classe" WHERE "etudiantId" IN (SELECT "etudiantId" FROM "inscriptions" WHERE "etudiantId" = ANY($1))`, ids.utilisateurs);
    await q(`DELETE FROM "inscriptions" WHERE "etudiantId" = ANY($1)`, ids.utilisateurs);
    await q(`DELETE FROM "ues" WHERE "id" = ANY($1)`, ids.ues);
    await q(`DELETE FROM "ues_annees" WHERE "uniteId" = ANY($1)`, ids.unites);
    await q(`DELETE FROM "unites_enseignement" WHERE "id" = ANY($1)`, ids.unites);
    await q(`DELETE FROM "classes_annees" WHERE "classeId" = ANY($1)`, ids.classes);
    await q(`DELETE FROM "classes" WHERE "id" = ANY($1)`, ids.classes);
    await q(`DELETE FROM "salles" WHERE "id" = ANY($1)`, ids.salles);
    await q(`DELETE FROM "semestres_annees" WHERE "id" = ANY($1)`, ids.semestresAnnees);
    await q(`DELETE FROM "annees_academiques" WHERE "id" = ANY($1)`, ids.annees);
    await q(`DELETE FROM "semestres" WHERE "parcoursId" = ANY($1)`, ids.parcours);
    await q(`DELETE FROM "parcours" WHERE "id" = ANY($1)`, ids.parcours);
    await q(`DELETE FROM "filieres" WHERE "id" = ANY($1)`, ids.filieres);
    await q(`DELETE FROM "cycles" WHERE "id" = ANY($1)`, ids.cycles);
    await q(`DELETE FROM "utilisateurs" WHERE "id" = ANY($1)`, ids.utilisateurs);
    await app.close();
  });

  it("photo d'identité : la Scolarité la dépose, la lit et la retire ; une image seulement, jamais l'étudiant", async () => {
    await http().get(`/etudiants/${etudiant.id}/photo`).set("Cookie", sco).expect(404);
    const vue = (await http().post(`/etudiants/${etudiant.id}/photo`).set("Cookie", sco).attach("photo", PNG, "photo.png").expect(201)).body;
    expect(vue.aPhoto).toBe(true);
    const lue = await http().get(`/etudiants/${etudiant.id}/photo`).set("Cookie", sco).expect(200);
    expect(lue.headers["content-type"]).toContain("image/png");
    expect(lue.headers["cross-origin-resource-policy"]).toBe("same-site"); // affichable par la balise <img> de la fiche
    expect(Buffer.compare(lue.body as Buffer, PNG)).toBe(0);

    // Un PDF n'est pas une photo ; l'étudiant n'a pas accès à la fiche de la Scolarité.
    await http().post(`/etudiants/${etudiant.id}/photo`).set("Cookie", sco).attach("photo", Buffer.from("%PDF-1.4 test"), "photo.png").expect(400);
    await http().get(`/etudiants/${etudiant.id}/photo`).set("Authorization", `Bearer ${jwtEtudiant}`).expect(403);

    await http().delete(`/etudiants/${etudiant.id}/photo`).set("Cookie", sco).expect(204);
    expect((await http().get(`/etudiants/${etudiant.id}`).set("Cookie", sco).expect(200)).body.aPhoto).toBe(false);
  });

  it("prévient le titulaire d'une connexion depuis un appareil jamais vu, une seule fois par appareil", async () => {
    const alertes = () => transport.de(JETON_ETU, "NOUVEL_APPAREIL");
    const avant = alertes().length;
    // Même téléphone qu'à la première connexion : rien.
    await connexionMobile(etudiant.identifiant, `app-etu-${x}`);
    // Nouveau navigateur : alerte, qui nomme l'appareil et renvoie vers le compte.
    await connexionWeb(etudiant.identifiant, CHROME_WINDOWS);
    await attendre(() => alertes().length === avant + 1);
    const alerte = alertes().at(-1)!;
    expect(alerte.title).toBe("Nouvelle connexion à votre compte");
    expect(alerte.body).toContain("Chrome sur Windows");
    expect(alerte.data).toMatchObject({ lien: "/compte" });
    // Le même navigateur, même mis à jour : déjà connu, aucune nouvelle alerte ; un autre navigateur : une alerte.
    await connexionWeb(etudiant.identifiant, CHROME_WINDOWS.replace("131.0.0.0", "132.0.0.0"));
    await connexionWeb(etudiant.identifiant, FIREFOX_LINUX);
    await attendre(() => alertes().length === avant + 2);
    await new Promise((r) => setTimeout(r, 300));
    expect(alertes().length).toBe(avant + 2);
    // L'alerte figure aussi dans les notifications de l'application.
    const notifs = (await http().get("/notifications").set("Authorization", `Bearer ${jwtEtudiant}`).expect(200)).body as { titre?: string }[];
    expect(notifs.some((n) => n.titre === "Nouvelle connexion à votre compte")).toBe(true);
  });

  it("rappels du soir : fiche à rédiger au délégué, absence à justifier à l'étudiant, une seule fois par jour", async () => {
    const aujourdhui = formatDate(new Date());
    // Une séance effectuée aujourd'hui, sans fiche, où l'étudiant a été noté absent.
    await dataSource.query(`UPDATE "seances" SET "date" = $1, "statut" = 'effectuee' WHERE "id" = $2`, [aujourdhui, seanceIds[0]]);
    await dataSource.query(
      `INSERT INTO "presences" ("id", "seanceId", "etudiantId", "statut", "modeValidation", "sansTelephone", "heureValidation", "parentNotifie") VALUES ($1, $2, $3, 'absent', 'automatique', false, now(), true)`,
      [genererId("pre"), seanceIds[0], etudiant.id],
    );

    const avis = app.get(AvisPushService);
    await avis.rappelerFichesDuJour(aujourdhui);
    await avis.rappelerJustificatifsDuJour(aujourdhui);
    await attendre(() => transport.de(JETON_DEL, "RAPPEL_FICHE").length === 1 && transport.de(JETON_ETU, "RAPPEL_JUSTIFICATIF").length === 1);
    expect(transport.de(JETON_DEL, "RAPPEL_FICHE")[0].body).toContain(`VS ECUE ${x}`);
    expect(transport.de(JETON_DEL, "RAPPEL_FICHE")[0].data).toMatchObject({ lien: "/etudiant/fiches-de-cours" });
    expect(transport.de(JETON_ETU, "RAPPEL_JUSTIFICATIF")[0].data).toMatchObject({ lien: "/etudiant/presences" });
    // L'étudiant non délégué ne reçoit pas le rappel des fiches.
    expect(transport.de(JETON_ETU, "RAPPEL_FICHE")).toHaveLength(0);

    // Relancés plus tard dans la soirée : aucun doublon.
    await avis.rappelerFichesDuJour(aujourdhui);
    await avis.rappelerJustificatifsDuJour(aujourdhui);
    await new Promise((r) => setTimeout(r, 300));
    expect(transport.de(JETON_DEL, "RAPPEL_FICHE")).toHaveLength(1);
    expect(transport.de(JETON_ETU, "RAPPEL_JUSTIFICATIF")).toHaveLength(1);
  });

  it("export ciblé : une séance, un étudiant, un enseignant, une seule partie - jamais au-delà de ses droits", async () => {
    // Dépend du test précédent : séance seanceIds[0] effectuée aujourd'hui, l'étudiant y est absent.
    const lignes = (csv: string) => (csv ? csv.split("\n").slice(1) : []);
    const exporter = (cookie: string, params: Record<string, string>) =>
      http().get("/export").query({ format: "csv", ...params }).set("Cookie", cookie);

    // Une seule séance : sa feuille d'appel, ligne par ligne.
    const seance = (await exporter(sco, { etat: "presences", seanceId: seanceIds[0] }).expect(200)).text;
    expect(seance.split("\n")[0]).toContain("Matricule");
    expect(lignes(seance)).toHaveLength(1);
    expect(seance).toContain(`ETU-V${x}`);
    expect(seance).toContain("Absent");

    // Un seul étudiant : le délégué n'a aucune présence enregistrée.
    expect(lignes((await exporter(sco, { etat: "presences", etudiantId: delegue.id, seanceId: seanceIds[0] }).expect(200)).text)).toHaveLength(0);

    // Un seul enseignant : celui de la séance, puis un autre qui n'y a pas enseigné.
    expect(lignes((await exporter(dir, { etat: "presences", seanceId: seanceIds[0], enseignantId: enseignant.id }).expect(200)).text)).toHaveLength(1);
    expect(lignes((await exporter(dir, { etat: "presences", seanceId: seanceIds[0], enseignantId: autreEnseignant.id }).expect(200)).text)).toHaveLength(0);

    // Un enseignant n'exporte que ses propres séances, même s'il demande celles d'un autre (RG31).
    const cookieEnseignant = await connexionWeb(enseignant.identifiant);
    const cookieAutre = await connexionWeb(autreEnseignant.identifiant);
    expect(lignes((await exporter(cookieEnseignant, { etat: "presences", seanceId: seanceIds[0] }).expect(200)).text)).toHaveLength(1);
    expect(lignes((await exporter(cookieAutre, { etat: "presences", seanceId: seanceIds[0], enseignantId: enseignant.id }).expect(200)).text)).toHaveLength(0);

    // Une seule partie du tableau de bord, filtrée sur la classe : uniquement des lignes « Classe ».
    const parClasse = (await exporter(dir, { etat: "tableau-de-bord", partie: "classes", classeId, du: decaler(0), au: decaler(0) }).expect(200)).text;
    expect(lignes(parClasse).length).toBeGreaterThan(0);
    expect(lignes(parClasse).every((l) => l.startsWith("Classe,"))).toBe(true);
    await exporter(dir, { etat: "tableau-de-bord", partie: "nimporte" }).expect(400);

    // Un étudiant n'exporte rien.
    await http().get("/export").query({ etat: "presences", format: "csv" }).set("Authorization", `Bearer ${jwtEtudiant}`).expect(403);
  });

  it("adoption : comptes activés, téléphones liés et notifications par classe, pour la Scolarité seule", async () => {
    const lignes = (await http().get("/comptes-etudiants/adoption").set("Cookie", sco).expect(200)).body as { classeId: string; inscrits: number; actives: number; telephones: number; notifications: number }[];
    const ligne = lignes.find((l) => l.classeId === classeId);
    expect(ligne).toMatchObject({ inscrits: 2, actives: 2, telephones: 0, notifications: 2 });
    await http().get("/comptes-etudiants/adoption").set("Cookie", dir).expect(403);
  });
});
