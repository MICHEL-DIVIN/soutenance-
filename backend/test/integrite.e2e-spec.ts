import { INestApplication } from "@nestjs/common";
import { getDataSourceToken } from "@nestjs/typeorm";
import request from "supertest";
import type { DataSource } from "typeorm";
import { creerAppDeTest } from "./utils/creer-app.js";
import { numeroTest } from "./utils/numeros.js";
import { PersonnelAdministratifEntity } from "../src/identity/entities/personnel-administratif.entity.js";
import { EnseignantEntity } from "../src/identity/entities/enseignant.entity.js";
import { EtudiantEntity } from "../src/identity/entities/etudiant.entity.js";
import { hacherMotDePasse } from "../src/auth/securite.js";
import { genererId } from "../src/common/util/id-generator.js";

/**
 * Intégrité des données (audit du 20/10/2026, migration IntegriteDonnees) : aucun doublon, aucune référence
 * inconnue, aucune incohérence de dates ou d'heures ne passe - et chaque refus est un 400/404/409 explicite,
 * jamais une erreur 500.
 */
function formatDate(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
function decaler(jours: number): string {
  const d = new Date();
  d.setDate(d.getDate() + jours);
  return formatDate(d);
}

describe("Intégrité des données (e2e)", () => {
  let app: INestApplication;
  let dataSource: DataSource;
  let dir: string;
  let sco: string;
  const x = Math.random().toString(36).slice(2, 8);
  const ids: Record<string, string[]> = { utilisateurs: [], departements: [], classes: [], salles: [], ues: [], chapitres: [], annees: [], semestres: [], creneaux: [] };
  let departementId: string;
  let classeId: string;
  let autreClasseId: string;
  let salleId: string;
  let ueId: string;
  let anneeId: string;
  let enseignantId: string;
  const etudiants: { id: string; identifiant: string }[] = [];

  const http = () => request(app.getHttpServer());
  async function connexion(identifiant: string): Promise<string> {
    const r = await http().post("/auth/connexion").send({ identifiant, motDePasse: "Azerty12" }).expect(200);
    const c = r.headers["set-cookie"];
    return (Array.isArray(c) ? c[0] : c) as string;
  }
  async function creerPersonnel(fonction: "Direction" | "Gestionnaire de scolarité") {
    const p = dataSource.manager.create(PersonnelAdministratifEntity, {
      id: genererId("usr"),
      identifiant: `e2e_int_${fonction === "Direction" ? "dir" : "sco"}_${x}`,
      nom: "Test",
      prenom: fonction,
      contact: numeroTest(),
      fonction,
      statutCompte: "actif",
      motDePasseHash: await hacherMotDePasse("Azerty12"),
    });
    await dataSource.manager.save(p);
    ids.utilisateurs.push(p.id);
    return connexion(p.identifiant);
  }
  async function creerEtudiant(n: number) {
    const identifiant = `e2e_int_etu${n}_${x}`;
    const e = dataSource.manager.create(EtudiantEntity, {
      id: genererId("usr"),
      identifiant,
      matricule: identifiant,
      nom: `Integrite${n}`,
      prenom: x,
      contact: numeroTest(),
      dateNaissance: "2004-01-0" + n,
      statutCompte: "actif",
      motDePasseHash: await hacherMotDePasse("Azerty12"),
    });
    await dataSource.manager.save(e);
    ids.utilisateurs.push(e.id);
    return { id: e.id, identifiant };
  }

  beforeAll(async () => {
    app = await creerAppDeTest();
    await app.listen(0);
    dataSource = app.get<DataSource>(getDataSourceToken());
    dir = await creerPersonnel("Direction");
    sco = await creerPersonnel("Gestionnaire de scolarité");

    const ens = dataSource.manager.create(EnseignantEntity, {
      id: genererId("usr"),
      identifiant: `e2e_int_ens_${x}`,
      matricule: `e2e_int_ens_${x}`,
      nom: "Enseignant",
      prenom: x,
      contact: numeroTest(),
      specialite: "Info",
      statutCompte: "actif",
      motDePasseHash: await hacherMotDePasse("Azerty12"),
    });
    await dataSource.manager.save(ens);
    ids.utilisateurs.push(ens.id);
    enseignantId = ens.id;

    // Année couvrant aujourd'hui : celle d'un autre fichier si elle existe encore, sinon la nôtre.
    const ref = (await http().get("/referentiel").set("Cookie", dir).expect(200)).body;
    if (ref.anneeCouranteId) anneeId = ref.anneeCouranteId;
    else {
      const a = await http().post("/annees").set("Cookie", dir).send({ libelle: `Integrite ${x}`, dateDebut: decaler(-60), dateFin: decaler(200) }).expect(201);
      anneeId = a.body.id;
      ids.annees.push(anneeId);
    }

    departementId = (await http().post("/departements").set("Cookie", dir).send({ nom: `Département ${x}` }).expect(201)).body.id;
    ids.departements.push(departementId);
    classeId = (await http().post("/classes").set("Cookie", dir).send({ codeMatricule: "LC", nom: `Classe ${x}`, filiere: "GL", niveau: "L1", departementId }).expect(201)).body.id;
    autreClasseId = (await http().post("/classes").set("Cookie", dir).send({ codeMatricule: "LC", nom: `Autre classe ${x}`, filiere: "GL", niveau: "L2", departementId }).expect(201)).body.id;
    ids.classes.push(classeId, autreClasseId);
    salleId = (await http().post("/salles").set("Cookie", dir).send({ nom: `Salle ${x}`, capacite: 30, batiment: "A" }).expect(201)).body.id;
    ids.salles.push(salleId);
    ueId = (await http().post("/ues").set("Cookie", dir).send({ nom: `UE ${x}`, volumeHoraire: 30, semestreLmd: 1, departementId, titulaireId: enseignantId }).expect(201)).body.id;
    ids.ues.push(ueId);

    for (const n of [1, 2, 3]) etudiants.push(await creerEtudiant(n));
    for (const e of etudiants.slice(0, 2)) {
      await http().post("/inscriptions").set("Cookie", sco).send({ etudiantId: e.id, classeId, anneeId, dateInscription: formatDate(new Date()) }).expect(201);
    }
  });

  afterAll(async () => {
    const q = (sql: string, liste: string[]) => (liste.length ? dataSource.query(sql, [liste]) : Promise.resolve());
    const tous = ids.utilisateurs;
    await q(`DELETE FROM "bureaux_de_classe" WHERE "etudiantId" = ANY($1)`, tous);
    await q(`DELETE FROM "inscriptions" WHERE "etudiantId" = ANY($1)`, tous);
    await q(`DELETE FROM "seances" WHERE "emploiDuTempsId" IN (SELECT "id" FROM "emplois_du_temps" WHERE "ueId" = ANY($1))`, ids.ues);
    await q(`DELETE FROM "emplois_du_temps" WHERE "ueId" = ANY($1)`, ids.ues);
    await q(`DELETE FROM "chapitres" WHERE "ueId" = ANY($1)`, ids.ues);
    await q(`DELETE FROM "ues" WHERE "id" = ANY($1)`, ids.ues);
    await q(`DELETE FROM "inscriptions" WHERE "classeId" = ANY($1)`, ids.classes);
    await q(`DELETE FROM "classes" WHERE "id" = ANY($1)`, ids.classes);
    await q(`DELETE FROM "salles" WHERE "id" = ANY($1)`, ids.salles);
    await q(`DELETE FROM "semestres" WHERE "id" = ANY($1)`, ids.semestres);
    await q(`DELETE FROM "semestres" WHERE "anneeId" = ANY($1)`, ids.annees);
    await q(`DELETE FROM "annees_academiques" WHERE "id" = ANY($1)`, ids.annees);
    await q(`DELETE FROM "departements" WHERE "id" = ANY($1)`, ids.departements);
    await q(`DELETE FROM "utilisateurs" WHERE "id" = ANY($1)`, tous);
    await app.close();
  });

  describe("aucun libellé en double (casse, accents, espaces et ponctuation ignorés)", () => {
    it("refuse un département de même nom, écrit autrement", async () => {
      const r = await http().post("/departements").set("Cookie", dir).send({ nom: `  DÉPARTEMENT-${x.toUpperCase()} ` }).expect(409);
      expect(r.body.code).toBe("CONFLIT");
    });
    it("refuse de renommer un département comme un autre", async () => {
      const autre = (await http().post("/departements").set("Cookie", dir).send({ nom: `Autre département ${x}` }).expect(201)).body.id;
      ids.departements.push(autre);
      await http().patch(`/departements/${autre}`).set("Cookie", dir).send({ nom: `departement ${x}` }).expect(409);
    });
    it("refuse classe, salle et UE en double", async () => {
      await http().post("/classes").set("Cookie", dir).send({ codeMatricule: "LC", nom: `classe  ${x}`, filiere: "X", niveau: "L1", departementId }).expect(409);
      await http().post("/salles").set("Cookie", dir).send({ nom: `SALLE ${x}`, capacite: 10, batiment: "B" }).expect(409);
      await http().post("/ues").set("Cookie", dir).send({ nom: `ue ${x}`, volumeHoraire: 10, semestreLmd: 1, departementId }).expect(409);
    });
    it("refuse un libellé vide ou sans lettre ni chiffre", async () => {
      await http().post("/departements").set("Cookie", dir).send({ nom: "    " }).expect(400);
      await http().post("/salles").set("Cookie", dir).send({ nom: "---", capacite: 10, batiment: "B" }).expect(400);
    });
    it("ne laisse passer qu'une création sur dix requêtes simultanées identiques", async () => {
      const nom = `Simultané ${x}`;
      const r = await Promise.all(Array.from({ length: 10 }, () => http().post("/departements").set("Cookie", dir).send({ nom })));
      const crees = r.filter((x) => x.status === 201);
      expect(crees).toHaveLength(1);
      expect(r.filter((x) => x.status === 409)).toHaveLength(9);
      ids.departements.push(crees[0].body.id);
    });
  });

  describe("références vérifiées avant l'écriture", () => {
    it("répond 404 pour une référence inconnue, jamais 500", async () => {
      await http().post("/classes").set("Cookie", dir).send({ codeMatricule: "LC", nom: `Orpheline ${x}`, filiere: "X", niveau: "L1", departementId: "dep_inconnu" }).expect(404);
      await http().post("/chapitres").set("Cookie", dir).send({ ueId: "ue_inconnue", titre: "T", objectifPedagogique: "O", ordre: 0 }).expect(404);
      await http().post("/semestres").set("Cookie", dir).send({ anneeId: "ann_inconnue", libelle: "S", cycle: "licence", ordre: 1, dateDebut: "2091-01-01", dateFin: "2091-06-01" }).expect(404);
    });
    it("refuse un étudiant comme titulaire d'UE ou enseignant d'un créneau", async () => {
      await http().post("/ues").set("Cookie", dir).send({ nom: `UE étudiante ${x}`, volumeHoraire: 10, semestreLmd: 1, departementId, titulaireId: etudiants[0].id }).expect(400);
    });
    it("refuse d'inscrire ou d'élire un compte qui n'est pas étudiant", async () => {
      await http().post("/inscriptions").set("Cookie", sco).send({ etudiantId: enseignantId, classeId, anneeId, dateInscription: formatDate(new Date()) }).expect(404);
      await http().post("/bureaux").set("Cookie", sco).send({ classeId, anneeId, etudiantId: enseignantId, role: "delegue", dateElection: formatDate(new Date()) }).expect(404);
    });
  });

  describe("dates et heures cohérentes", () => {
    it("refuse une date mal formée ou impossible", async () => {
      await http().post("/annees").set("Cookie", dir).send({ libelle: `A ${x}`, dateDebut: "abc", dateFin: "2091-07-01" }).expect(400);
      await http().post("/annees").set("Cookie", dir).send({ libelle: `B ${x}`, dateDebut: "2091-02-30", dateFin: "2091-07-01" }).expect(400);
    });
    it("refuse une année qui finit avant de commencer, ou qui en chevauche une autre", async () => {
      await http().post("/annees").set("Cookie", dir).send({ libelle: `C ${x}`, dateDebut: "2091-09-01", dateFin: "2091-01-01" }).expect(400);
      await http().post("/annees").set("Cookie", dir).send({ libelle: `D ${x}`, dateDebut: decaler(-1), dateFin: decaler(1) }).expect(409);
    });
    it("garde chaque semestre dans son année et son cycle, sans chevauchement ni libellé en double", async () => {
      const licence = (o: 1 | 2) => ({ anneeId, cycle: "licence", ordre: o });
      const s = await http().post("/semestres").set("Cookie", dir).send({ ...licence(1), libelle: `S1 ${x}`, dateDebut: decaler(0), dateFin: decaler(5) }).expect(201);
      ids.semestres.push(s.body.id);
      await http().post("/semestres").set("Cookie", dir).send({ ...licence(2), libelle: `Hors ${x}`, dateDebut: "1990-01-01", dateFin: "1990-02-01" }).expect(400);
      await http().post("/semestres").set("Cookie", dir).send({ ...licence(2), libelle: `s1  ${x}`, dateDebut: decaler(10), dateFin: decaler(11) }).expect(409);
      await http().post("/semestres").set("Cookie", dir).send({ ...licence(1), libelle: `Autre ${x}`, dateDebut: decaler(10), dateFin: decaler(11) }).expect(409);
      await http().post("/semestres").set("Cookie", dir).send({ ...licence(2), libelle: `S2 ${x}`, dateDebut: decaler(3), dateFin: decaler(8) }).expect(409);
      // Le cycle master a son propre calendrier : même libellé et mêmes dates que la licence, accepté.
      const m = await http().post("/semestres").set("Cookie", dir).send({ anneeId, cycle: "master", ordre: 1, libelle: `S1 ${x}`, dateDebut: decaler(0), dateFin: decaler(5) }).expect(201);
      ids.semestres.push(m.body.id);
    });
    it("refuse un créneau qui finit avant de commencer, ou confié à un étudiant", async () => {
      const semestreId = ids.semestres[0];
      const base = { jour: "samedi", ueId, classeId, salleId, semestreId };
      await http().post("/creneaux").set("Cookie", dir).send({ ...base, heureDebut: "14:00", heureFin: "10:00", enseignantId }).expect(400);
      await http().post("/creneaux").set("Cookie", dir).send({ ...base, heureDebut: "10:00", heureFin: "10:00", enseignantId }).expect(400);
      await http().post("/creneaux").set("Cookie", dir).send({ ...base, heureDebut: "10:00", heureFin: "12:00", enseignantId: etudiants[0].id }).expect(400);
    });
    it("refuse un filtre de période mal formé ou inversé", async () => {
      await http().get("/seances?du=abc").set("Cookie", dir).expect(400);
      await http().get("/tableau-de-bord?du=2026-12-01&au=2026-01-01").set("Cookie", dir).expect(400);
    });
  });

  describe("créneau publié et programme", () => {
    it("ne modifie plus un créneau une fois publié", async () => {
      const semestreId = ids.semestres[0];
      const c = await http().post("/creneaux").set("Cookie", dir).send({ jour: "lundi", heureDebut: "08:00", heureFin: "10:00", ueId, enseignantId, classeId, salleId, semestreId }).expect(201);
      await http().post(`/semestres/${semestreId}/publication`).set("Cookie", dir).expect(200);
      const r = await http().patch(`/creneaux/${c.body.id}`).set("Cookie", dir).send({ heureDebut: "06:00", heureFin: "07:00" }).expect(409);
      expect(r.body.code).toBe("CONFLIT");
    });
    it("tient le semestre des UE : obligatoire, cohérent avec la classe et avec l'emploi du temps déjà saisi", async () => {
      const semestreId = ids.semestres[0]; // licence, 1re période : une classe de L1 y est en S1
      await http().post("/ues").set("Cookie", dir).send({ nom: `UE sans semestre ${x}`, volumeHoraire: 10, departementId }).expect(400);
      await http().post("/ues").set("Cookie", dir).send({ nom: `UE S11 ${x}`, volumeHoraire: 10, semestreLmd: 11, departementId }).expect(400);
      const ueS5 = (await http().post("/ues").set("Cookie", dir).send({ nom: `UE S5 ${x}`, volumeHoraire: 10, semestreLmd: 5, departementId }).expect(201)).body.id;
      ids.ues.push(ueS5);
      const r = await http().post("/creneaux").set("Cookie", dir).send({ jour: "mardi", heureDebut: "08:00", heureFin: "10:00", ueId: ueS5, enseignantId, classeId, salleId, semestreId }).expect(400);
      expect(r.body.erreur).toContain("S5");
      // L'UE de S1 a déjà un créneau en L1 : la passer en S5, ou retirer son semestre, est refusé.
      await http().patch(`/ues/${ueId}`).set("Cookie", dir).send({ semestreLmd: 5 }).expect(409);
      await http().patch(`/ues/${ueId}`).set("Cookie", dir).send({ semestreLmd: null }).expect(400);
      await http().patch(`/ues/${ueId}`).set("Cookie", dir).send({ semestreLmd: 1 }).expect(200);
      // Même garde côté classe : la L1 ne peut pas devenir une L3 tant qu'elle suit une UE de S1.
      await http().patch(`/classes/${classeId}`).set("Cookie", dir).send({ niveau: "L3" }).expect(409);
    });
    it("rattache l'enseignant à un département et filtre la charge par année et période", async () => {
      await http().post("/enseignants").set("Cookie", dir).send({ nom: "N", prenom: "P", contact: "+242061234567", specialite: "X" }).expect(400);
      await http().patch(`/enseignants/${enseignantId}`).set("Cookie", dir).send({ departementId }).expect(200);
      await http().patch(`/departements/${departementId}`).set("Cookie", dir).send({ chefId: enseignantId }).expect(200);
      await http().get(`/enseignants/charge?anneeId=${anneeId}&ordre=3`).set("Cookie", dir).expect(400);
      const p1 = (await http().get(`/enseignants/charge?anneeId=${anneeId}&ordre=1&departementId=${departementId}`).set("Cookie", dir).expect(200)).body as { enseignant: { id: string }; ues: { id: string }[]; creneaux: unknown[] }[];
      const lui = p1.find((c) => c.enseignant.id === enseignantId);
      expect(lui?.ues.map((u) => u.id)).toContain(ueId); // UE de S1 : 1re période
      expect(lui?.creneaux.length).toBeGreaterThan(0);
      const p2 = (await http().get(`/enseignants/charge?anneeId=${anneeId}&ordre=2&departementId=${departementId}`).set("Cookie", dir).expect(200)).body as typeof p1;
      expect(p2.find((c) => c.enseignant.id === enseignantId)?.ues ?? []).toHaveLength(0); // ni UE paire, ni créneau
      // Changer de département lui retire la direction de l'ancien.
      const autre = (await http().post("/departements").set("Cookie", dir).send({ nom: `Dép. chef ${x}` }).expect(201)).body.id;
      ids.departements.push(autre);
      await http().patch(`/enseignants/${enseignantId}`).set("Cookie", dir).send({ departementId: autre }).expect(200);
      const ref = (await http().get("/referentiel").set("Cookie", dir).expect(200)).body as { departements: { id: string; chefId: string | null }[] };
      expect(ref.departements.find((d) => d.id === departementId)?.chefId).toBeNull();
    });
    it("refuse un cycle, un parent d'une autre UE, un titre en double et un changement d'UE", async () => {
      const ue = (await http().post("/ues").set("Cookie", dir).send({ nom: `UE arbre ${x}`, volumeHoraire: 10, semestreLmd: 1, departementId }).expect(201)).body.id;
      ids.ues.push(ue);
      const c1 = (await http().post("/chapitres").set("Cookie", dir).send({ ueId: ue, titre: "Chapitre 1", objectifPedagogique: "O", ordre: 0 }).expect(201)).body.id;
      const c2 = (await http().post("/chapitres").set("Cookie", dir).send({ ueId: ue, parentId: c1, titre: "Chapitre 1.1", objectifPedagogique: "O", ordre: 0 }).expect(201)).body.id;
      await http().patch(`/chapitres/${c1}`).set("Cookie", dir).send({ parentId: c1 }).expect(400);
      await http().patch(`/chapitres/${c1}`).set("Cookie", dir).send({ parentId: c2 }).expect(400);
      await http().post("/chapitres").set("Cookie", dir).send({ ueId: ue, titre: " chapitre-1 ", objectifPedagogique: "O", ordre: 1 }).expect(409);
      const autre = (await http().post("/chapitres").set("Cookie", dir).send({ ueId, titre: "Ailleurs", objectifPedagogique: "O", ordre: 0 }).expect(201)).body.id;
      await http().post("/chapitres").set("Cookie", dir).send({ ueId: ue, parentId: autre, titre: "Mal rangé", objectifPedagogique: "O", ordre: 0 }).expect(400);
      await http().patch(`/chapitres/${c2}`).set("Cookie", dir).send({ ueId }).expect(400);
    });
  });

  describe("dossier étudiant", () => {
    it("refuse une seconde inscription la même année, et la modification de l'étudiant d'une inscription", async () => {
      const r = await http().post("/inscriptions").set("Cookie", sco).send({ etudiantId: etudiants[0].id, classeId: autreClasseId, anneeId, dateInscription: formatDate(new Date()) }).expect(409);
      expect(r.body.code).toBe("CONFLIT");
      const dossier = (await http().get(`/etudiants/${etudiants[0].id}`).set("Cookie", sco).expect(200)).body;
      await http().patch(`/inscriptions/${dossier.inscriptions[0].id}`).set("Cookie", sco).send({ etudiantId: etudiants[1].id }).expect(400);
    });
    it("refuse de créer une seconde fois un étudiant déjà connu (nom, prénom, naissance)", async () => {
      const r = await http().post("/etudiants").set("Cookie", sco).send({ nom: " INTEGRITE1 ", prenom: x, dateNaissance: "2004-01-01", matricule: "LIC-INTEG-IX-99-26", classeId, dateInscription: formatDate(new Date()) }).expect(409);
      expect(r.body.erreur).toContain(etudiants[0].identifiant);
    });
    it("refuse un enseignant au numéro invalide ou déjà utilisé", async () => {
      await http().post("/enseignants").set("Cookie", dir).send({ nom: "N", prenom: "P", contact: "abc", specialite: "X", departementId }).expect(400);
      const contact = (await dataSource.getRepository(EtudiantEntity).findOneByOrFail({ id: etudiants[0].id })).contact as string;
      await http().post("/enseignants").set("Cookie", dir).send({ nom: "N", prenom: "P", contact: contact.replace(/(\d{3})/g, "$1 "), specialite: "X", departementId }).expect(409);
    });
    it("encadre les élections : inscrit dans la classe, pas dans le futur, pas de réélection ni de cumul", async () => {
      const aujourdhui = formatDate(new Date());
      await http().post("/bureaux").set("Cookie", sco).send({ classeId, anneeId, etudiantId: etudiants[2].id, role: "delegue", dateElection: aujourdhui }).expect(400);
      await http().post("/bureaux").set("Cookie", sco).send({ classeId, anneeId, etudiantId: etudiants[0].id, role: "delegue", dateElection: decaler(30) }).expect(400);
      await http().post("/bureaux").set("Cookie", sco).send({ classeId, anneeId, etudiantId: etudiants[0].id, role: "delegue", dateElection: aujourdhui }).expect(201);
      await http().post("/bureaux").set("Cookie", sco).send({ classeId, anneeId, etudiantId: etudiants[0].id, role: "delegue", dateElection: aujourdhui }).expect(409);
      await http().post("/bureaux").set("Cookie", sco).send({ classeId, anneeId, etudiantId: etudiants[0].id, role: "sous_delegue", dateElection: aujourdhui }).expect(409);
      await http().post("/bureaux").set("Cookie", sco).send({ classeId, anneeId, etudiantId: etudiants[1].id, role: "sous_delegue", dateElection: aujourdhui }).expect(201);
    });
  });
});
