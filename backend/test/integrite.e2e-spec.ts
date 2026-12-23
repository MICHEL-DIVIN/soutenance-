import { INestApplication } from "@nestjs/common";
import { getDataSourceToken } from "@nestjs/typeorm";
import request from "supertest";
import type { DataSource } from "typeorm";
import { creerAppDeTest } from "./utils/creer-app.js";
import { numeroTest } from "./utils/numeros.js";
import { creerMaquette, supprimerMaquettes, type Maquette } from "./utils/maquette.js";
import { semestreDuParcours } from "./utils/structure-lmd.js";
import { PersonnelAdministratifEntity } from "../src/identity/entities/personnel-administratif.entity.js";
import { EnseignantEntity } from "../src/identity/entities/enseignant.entity.js";
import { EtudiantEntity } from "../src/identity/entities/etudiant.entity.js";
import { AdministrateurEntity } from "../src/identity/entities/administrateur.entity.js";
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
  let adm: string;
  const x = Math.random().toString(36).slice(2, 8);
  const ids: Record<string, string[]> = { utilisateurs: [], cycles: [], classes: [], salles: [], ues: [], contenus: [], unites: [] };
  let maquette: Maquette | undefined;
  let classeId: string;
  let autreClasseId: string;
  let salleId: string;
  let ueId: string;
  let anneeId: string;
  let semestreAnneeId: string;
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
  async function creerAdministrateur() {
    const a = dataSource.manager.create(AdministrateurEntity, {
      id: genererId("usr"),
      identifiant: `e2e_int_adm_${x}`,
      nom: "Test",
      prenom: "Admin",
      contact: numeroTest(),
      statutCompte: "actif",
      motDePasseHash: await hacherMotDePasse("Azerty12"),
    });
    await dataSource.manager.save(a);
    ids.utilisateurs.push(a.id);
    return connexion(a.identifiant);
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
  /** Inscription de l'étudiant pour l'année de test (le bureau de classe se rattache à une inscription). */
  async function inscriptionDe(etudiantId: string): Promise<string> {
    const dossier = (await http().get(`/etudiants/${etudiantId}`).set("Cookie", sco).expect(200)).body as { inscriptions: { id: string; anneeId?: string; annee?: { id: string } }[] };
    const i = dossier.inscriptions.find((l) => (l.anneeId ?? l.annee?.id) === anneeId) ?? dossier.inscriptions[0];
    return i.id;
  }

  beforeAll(async () => {
    app = await creerAppDeTest();
    await app.listen(0);
    dataSource = app.get<DataSource>(getDataSourceToken());
    dir = await creerPersonnel("Direction");
    sco = await creerPersonnel("Gestionnaire de scolarité");
    adm = await creerAdministrateur();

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

    // Année couvrant aujourd'hui : celle d'un autre fichier si elle existe encore (deux années ne se chevauchent
    // jamais), sinon la nôtre ; son semestre S1 court sur les 6 prochains jours. Parcours couvrant L1 et L2.
    const ref = (await http().get("/referentiel").set("Cookie", dir).expect(200)).body;
    maquette = await creerMaquette(app, {
      direction: dir,
      scolarite: sco,
      suffixe: `INT${x}`,
      niveau: "L1",
      autresNiveaux: ["L2"],
      numeroSemestre: 1,
      dateDebut: decaler(0),
      dateFin: decaler(5),
      anneeDebut: decaler(-60),
      anneeFin: decaler(200),
      anneeExistanteId: ref.anneeCouranteId as string | null,
      nomClasse: `Classe ${x}`,
      nomEcue: `UE ${x}`,
      volumeHoraire: 30,
      titulaireId: enseignantId,
    });
    ({ classeId, ueId, anneeId, semestreAnneeId } = maquette);
    salleId = (await http().post("/salles").set("Cookie", sco).send({ nom: `Salle ${x}`, capacite: 30 }).expect(201)).body.id;
    ids.salles.push(salleId);
    autreClasseId = (await http().post("/classes").set("Cookie", sco).send({ codeMatricule: "LC", nom: `Autre classe ${x}`, filiereId: maquette.filiereId, cycleId: maquette.cycleId, parcoursId: maquette.parcoursId, niveauId: "niv_L2" }).expect(201)).body.id;
    ids.classes.push(autreClasseId);
    await http().post("/classes-annees").set("Cookie", sco).send({ classeId: autreClasseId, anneeId, salleId }).expect(201);

    for (const n of [1, 2, 3]) etudiants.push(await creerEtudiant(n));
    for (const e of etudiants.slice(0, 2)) {
      await http().post("/inscriptions").set("Cookie", sco).send({ etudiantId: e.id, classeId, anneeId, dateInscription: formatDate(new Date()) }).expect(201);
    }
  });

  afterAll(async () => {
    const q = (sql: string, liste: string[]) => (liste.length ? dataSource.query(sql, [liste]) : Promise.resolve());
    const tous = ids.utilisateurs;
    await q(`DELETE FROM "bureaux_de_classe" WHERE "etudiantId" IN (SELECT "etudiantId" FROM "inscriptions" WHERE "etudiantId" = ANY($1))`, tous);
    await q(`DELETE FROM "inscriptions" WHERE "etudiantId" = ANY($1)`, tous);
    await q(`DELETE FROM "seances" WHERE "emploiDuTempsId" IN (SELECT "id" FROM "emplois_du_temps" WHERE "ueId" = ANY($1))`, ids.ues);
    await q(`DELETE FROM "emplois_du_temps" WHERE "ueId" = ANY($1)`, ids.ues);
    await q(`DELETE FROM "contenus_notionnels" WHERE "ecueId" = ANY($1)`, ids.ues);
    await q(`DELETE FROM "ues" WHERE "id" = ANY($1)`, ids.ues);
    await q(`DELETE FROM "ues_annees" WHERE "uniteId" = ANY($1)`, ids.unites);
    await q(`DELETE FROM "unites_enseignement" WHERE "id" = ANY($1)`, ids.unites);
    await q(`DELETE FROM "inscriptions" WHERE "classeAnneeId" IN (SELECT "id" FROM "classes_annees" WHERE "classeId" = ANY($1))`, ids.classes);
    await q(`DELETE FROM "classes_annees" WHERE "classeId" = ANY($1)`, ids.classes);
    await q(`DELETE FROM "classes" WHERE "id" = ANY($1)`, ids.classes);
    if (maquette) await supprimerMaquettes((sql, p) => dataSource.query(sql, p), [maquette]);
    await q(`DELETE FROM "salles" WHERE "id" = ANY($1)`, ids.salles);
    await q(`DELETE FROM "cycles" WHERE "id" = ANY($1)`, ids.cycles);
    await q(`DELETE FROM "utilisateurs" WHERE "id" = ANY($1)`, tous);
    await app.close();
  });

  describe("aucun libellé en double", () => {
    it("refuse un cycle de même nom ou de même code", async () => {
      const nom = `Doctorat ${x}`;
      ids.cycles.push((await http().post("/cycles").set("Cookie", dir).send({ nom, code: `DOC${x}`, nbAnnees: 3 }).expect(201)).body.id);
      await http().post("/cycles").set("Cookie", dir).send({ nom: `Autre ${x}`, code: `doc${x}`, nbAnnees: 3 }).expect(409);
      const r = await http().post("/cycles").set("Cookie", dir).send({ nom, code: `DOC2${x}`, nbAnnees: 3 }).expect(409);
      expect(r.body.code).toBe("CONFLIT");
    });
    it("refuse classe et salle en double (casse, accents, espaces et ponctuation ignorés), ECUE en double dans son UE", async () => {
      await http().post("/classes").set("Cookie", sco).send({ codeMatricule: "LC", nom: `classe  ${x}`, parcoursId: maquette!.parcoursId, niveauId: "niv_L1" }).expect(409);
      await http().post("/salles").set("Cookie", sco).send({ nom: `SALLE ${x}`, capacite: 10 }).expect(409);
      await http().post("/ues").set("Cookie", dir).send({ uniteId: maquette!.uniteId, code: `AUTRE-${x}`, nom: `UE ${x}`, volumeHoraire: 10 }).expect(409);
      await http().post("/ues").set("Cookie", dir).send({ uniteId: maquette!.uniteId, code: `EC-INT${x}`, nom: `Autre ECUE ${x}`, volumeHoraire: 10 }).expect(409);
    });
    it("refuse un libellé vide ou sans lettre ni chiffre", async () => {
      await http().post("/cycles").set("Cookie", dir).send({ nom: "    ", code: `VIDE${x}`, nbAnnees: 3 }).expect(400);
      await http().post("/salles").set("Cookie", sco).send({ nom: "---", capacite: 10 }).expect(400);
    });
    it("ne laisse passer qu'une création sur dix requêtes simultanées identiques", async () => {
      const nom = `Simultané ${x}`;
      const r = await Promise.all(Array.from({ length: 10 }, () => http().post("/cycles").set("Cookie", dir).send({ nom, code: `SIM${x}`, nbAnnees: 3 })));
      const crees = r.filter((x) => x.status === 201);
      expect(crees).toHaveLength(1);
      expect(r.filter((x) => x.status === 409)).toHaveLength(9);
      ids.cycles.push(crees[0].body.id);
    });
  });

  describe("références vérifiées avant l'écriture", () => {
    it("répond 404 pour une référence inconnue, jamais 500", async () => {
      await http().post("/classes").set("Cookie", sco).send({ codeMatricule: "LC", nom: `Orpheline ${x}`, parcoursId: "par_inconnu", niveauId: "niv_L1" }).expect(404);
      await http().post("/classes-annees").set("Cookie", sco).send({ classeId: "cls_inconnue", anneeId }).expect(404);
      await http().post("/contenus").set("Cookie", dir).send({ ecueId: "ue_inconnue", titre: "T", objectifPedagogique: "O", ordre: 0 }).expect(404);
      await http().post("/annees/ann_inconnue/semestres").set("Cookie", dir).send({ semestreId: maquette!.semestreId, dateDebut: "2091-01-01", dateFin: "2091-06-01" }).expect(404);
      await http().post("/ues").set("Cookie", dir).send({ uniteId: "uni_inconnue", code: `X-${x}`, nom: `Sans UE ${x}`, volumeHoraire: 10 }).expect(404);
    });
    it("refuse un étudiant comme titulaire d'ECUE", async () => {
      await http().post("/ues").set("Cookie", dir).send({ uniteId: maquette!.uniteId, code: `ETU-${x}`, nom: `ECUE étudiante ${x}`, volumeHoraire: 10, titulaireId: etudiants[0].id }).expect(400);
    });
    it("refuse d'inscrire un compte qui n'est pas étudiant, et d'élire sur une inscription inconnue", async () => {
      await http().post("/inscriptions").set("Cookie", sco).send({ etudiantId: enseignantId, classeId, anneeId, dateInscription: formatDate(new Date()) }).expect(404);
      await http().post("/bureaux").set("Cookie", sco).send({ inscriptionId: "ins_inconnue", role: "delegue", dateElection: formatDate(new Date()) }).expect(404);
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
    it("garde chaque semestre dans son année, une seule fois par année", async () => {
      const s4 = await semestreDuParcours(app, dir, maquette!.parcoursId, 4);
      await http().post(`/annees/${anneeId}/semestres`).set("Cookie", dir).send({ semestreId: s4, dateDebut: "1990-01-01", dateFin: "1990-02-01" }).expect(400);
      await http().post(`/annees/${anneeId}/semestres`).set("Cookie", dir).send({ semestreId: maquette!.semestreId, dateDebut: decaler(10), dateFin: decaler(11) }).expect(409);
      await http().post(`/annees/${anneeId}/semestres`).set("Cookie", dir).send({ semestreId: "sem_inconnu", dateDebut: decaler(10), dateFin: decaler(11) }).expect(404);
    });
    it("refuse un créneau qui finit avant de commencer, ou confié à un étudiant", async () => {
      const base = { jour: "samedi", ueId, classeId };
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
      const c = await http().post("/creneaux").set("Cookie", dir).send({ jour: "lundi", heureDebut: "08:00", heureFin: "10:00", ueId, enseignantId, classeId }).expect(201);
      await http().post(`/semestres-annees/${semestreAnneeId}/publication`).set("Cookie", dir).expect(200);
      const r = await http().patch(`/creneaux/${c.body.id}`).set("Cookie", dir).send({ heureDebut: "06:00", heureFin: "07:00" }).expect(409);
      expect(r.body.code).toBe("CONFLIT");
    });
    it("RG3 : un ECUE se déroule dans le semestre de son UE, qui doit être celui du niveau de la classe", async () => {
      // ECUE sans UE : refusé (l'UE est obligatoire).
      await http().post("/ues").set("Cookie", dir).send({ code: `SANS-${x}`, nom: `ECUE sans UE ${x}`, volumeHoraire: 10 }).expect(400);
      // UE de S3 (niveau L2) : son ECUE ne se place pas dans la classe de L1. S3 s'ouvre d'abord dans l'année,
      // aux mêmes dates que S1 (deux niveaux différents peuvent se dérouler en même temps).
      const ref = (await http().get("/referentiel").set("Cookie", dir).expect(200)).body as { annees: { id: string; semestres: { id: string; dateDebut: string; dateFin: string }[] }[] };
      const s1 = ref.annees.find((a) => a.id === anneeId)!.semestres.find((s) => s.id === semestreAnneeId)!;
      const s3 = await semestreDuParcours(app, dir, maquette!.parcoursId, 3);
      await http().post(`/annees/${anneeId}/semestres`).set("Cookie", dir).send({ semestreId: s3, dateDebut: s1.dateDebut, dateFin: s1.dateFin }).expect(201);
      const uniteS3 = (await http().post("/unites").set("Cookie", dir).send({ parcoursId: maquette!.parcoursId, anneeId, semestreId: s3, code: `UE3-${x}`, nom: `UE S3 ${x}` }).expect(201)).body.id;
      ids.unites.push(uniteS3);
      const ecueS3 = (await http().post("/ues").set("Cookie", dir).send({ uniteId: uniteS3, code: `EC3-${x}`, nom: `ECUE S3 ${x}`, volumeHoraire: 10 }).expect(201)).body.id;
      ids.ues.push(ecueS3);
      await http().post("/creneaux").set("Cookie", dir).send({ jour: "mardi", heureDebut: "08:00", heureFin: "10:00", ueId: ecueS3, enseignantId, classeId }).expect(400);
      // La classe de L1 suit une UE de S1 : elle ne peut pas passer en L2.
      await http().patch(`/classes/${classeId}`).set("Cookie", sco).send({ niveauId: "niv_L2" }).expect(409);
    });
    it("filtre la charge des enseignants par année et période", async () => {
      await http().get(`/enseignants/charge?anneeId=${anneeId}&ordre=3`).set("Cookie", dir).expect(400);
      const p1 = (await http().get(`/enseignants/charge?anneeId=${anneeId}&ordre=1`).set("Cookie", dir).expect(200)).body as { enseignant: { id: string }; ues: { id: string }[]; creneaux: unknown[] }[];
      const lui = p1.find((c) => c.enseignant.id === enseignantId);
      expect(lui?.ues.map((u) => u.id)).toContain(ueId); // ECUE d'une UE de S1 : 1re période
      expect(lui?.creneaux.length).toBeGreaterThan(0);
      const p2 = (await http().get(`/enseignants/charge?anneeId=${anneeId}&ordre=2`).set("Cookie", dir).expect(200)).body as typeof p1;
      expect((p2.find((c) => c.enseignant.id === enseignantId)?.ues ?? []).map((u) => u.id)).not.toContain(ueId);
    });
    it("refuse un contenu notionnel en double dans son ECUE", async () => {
      ids.contenus.push((await http().post("/contenus").set("Cookie", dir).send({ ecueId: ueId, titre: "Chapitre 1", objectifPedagogique: "O", ordre: 0 }).expect(201)).body.id);
      await http().post("/contenus").set("Cookie", dir).send({ ecueId: ueId, titre: "Chapitre 1", objectifPedagogique: "O", ordre: 1 }).expect(409);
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
    it("refuse un enseignant au numéro invalide ou déjà utilisé (compte créé par l'administrateur)", async () => {
      await http().post("/enseignants").set("Cookie", adm).send({ nom: "N", prenom: "P", contact: "abc", specialite: "X" }).expect(400);
      const contact = (await dataSource.getRepository(EtudiantEntity).findOneByOrFail({ id: etudiants[0].id })).contact as string;
      await http().post("/enseignants").set("Cookie", adm).send({ nom: "N", prenom: "P", contact: contact.replace(/(\d{3})/g, "$1 "), specialite: "X" }).expect(409);
    });
    it("encadre les élections : pas dans le futur, pas de réélection ni de cumul", async () => {
      const aujourdhui = formatDate(new Date());
      const ins0 = await inscriptionDe(etudiants[0].id);
      const ins1 = await inscriptionDe(etudiants[1].id);
      await http().post("/bureaux").set("Cookie", sco).send({ inscriptionId: ins0, role: "delegue", dateElection: decaler(30) }).expect(400);
      await http().post("/bureaux").set("Cookie", sco).send({ inscriptionId: ins0, role: "delegue", dateElection: aujourdhui }).expect(201);
      await http().post("/bureaux").set("Cookie", sco).send({ inscriptionId: ins0, role: "delegue", dateElection: aujourdhui }).expect(409);
      await http().post("/bureaux").set("Cookie", sco).send({ inscriptionId: ins0, role: "sous_delegue", dateElection: aujourdhui }).expect(409);
      await http().post("/bureaux").set("Cookie", sco).send({ inscriptionId: ins1, role: "sous_delegue", dateElection: aujourdhui }).expect(201);
    });
  });
});
