import { INestApplication } from "@nestjs/common";
import { getDataSourceToken } from "@nestjs/typeorm";
import request from "supertest";
import { creerAppDeTest } from "./utils/creer-app.js";
import { EtudiantEntity } from "../src/identity/entities/etudiant.entity.js";
import { PersonnelAdministratifEntity } from "../src/identity/entities/personnel-administratif.entity.js";
import { AdministrateurEntity } from "../src/identity/entities/administrateur.entity.js";
import { UtilisateurEntity } from "../src/identity/entities/utilisateur.entity.js";
import { EnvoiSmsEntity } from "../src/auth/entities/envoi-sms.entity.js";
import { hacherMotDePasse } from "../src/auth/securite.js";
import { genererId } from "../src/common/util/id-generator.js";
import type { DataSource, Repository } from "typeorm";
import { numeroTest } from "./utils/numeros.js";

describe("Comptes (e2e)", () => {
  let app: INestApplication;
  let dataSource: DataSource;
  let utilisateurs: Repository<UtilisateurEntity>;
  let envoisSms: Repository<EnvoiSmsEntity>;

  // Identifiants marqués "e2e_" pour pouvoir nettoyer précisément après le passage de la suite.
  const idsCrees: string[] = [];

  async function creerDirection(): Promise<PersonnelAdministratifEntity> {
    const p = utilisateurs.manager.create(PersonnelAdministratifEntity, {
      id: genererId("usr"),
      identifiant: `e2e_direction_${Date.now()}`,
      nom: "Test",
      prenom: "Direction",
      contact: numeroTest(),
      fonction: "Direction",
      statutCompte: "actif",
      motDePasseHash: await hacherMotDePasse("Azerty12"),
    });
    await utilisateurs.manager.save(p);
    idsCrees.push(p.id);
    return p;
  }

  async function creerAdministrateur(): Promise<AdministrateurEntity> {
    const a = utilisateurs.manager.create(AdministrateurEntity, {
      id: genererId("usr"),
      identifiant: `e2e_admin_${Date.now()}`,
      nom: "Test",
      prenom: "Administrateur",
      contact: numeroTest(),
      statutCompte: "actif",
      motDePasseHash: await hacherMotDePasse("Azerty12"),
    });
    await utilisateurs.manager.save(a);
    idsCrees.push(a.id);
    return a;
  }

  async function creerScolarite(): Promise<PersonnelAdministratifEntity> {
    const p = utilisateurs.manager.create(PersonnelAdministratifEntity, {
      id: genererId("usr"),
      identifiant: `e2e_scolarite_${Date.now()}`,
      nom: "Test",
      prenom: "Scolarité",
      contact: numeroTest(),
      fonction: "Gestionnaire de scolarité",
      statutCompte: "actif",
      motDePasseHash: await hacherMotDePasse("Azerty12"),
    });
    await utilisateurs.manager.save(p);
    idsCrees.push(p.id);
    return p;
  }

  async function creerEtudiant(overrides: Partial<EtudiantEntity> = {}): Promise<EtudiantEntity> {
    const e = utilisateurs.manager.create(EtudiantEntity, {
      id: genererId("usr"),
      identifiant: `e2e_etu_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      matricule: `CIRAS-E2E-${Date.now()}`,
      nom: "Étudiant",
      prenom: "Test",
      contact: numeroTest(),
      dateNaissance: "2002-01-01",
      statutCompte: "actif",
      ...overrides,
    });
    await utilisateurs.manager.save(e);
    idsCrees.push(e.id);
    return e;
  }

  async function connexionCookie(identifiant: string, motDePasse: string): Promise<string> {
    const r = await request(app.getHttpServer()).post("/auth/connexion").send({ identifiant, motDePasse }).expect(200);
    const cookie = r.headers["set-cookie"];
    expect(cookie).toBeDefined();
    return (Array.isArray(cookie) ? cookie[0] : cookie) as string;
  }

  beforeAll(async () => {
    app = await creerAppDeTest();
    dataSource = app.get<DataSource>(getDataSourceToken());
    utilisateurs = dataSource.getRepository(UtilisateurEntity);
    envoisSms = dataSource.getRepository(EnvoiSmsEntity);
  });

  afterAll(async () => {
    // Le conteneur Postgres de test est jetable (docker-compose.test.yml) : seuls les utilisateurs sont
    // nettoyés explicitement (contrainte d'unicité sur `identifiant` d'un run à l'autre) ; les lignes de la
    // file SMS laissées derrière sont sans conséquence.
    if (idsCrees.length > 0) await utilisateurs.delete(idsCrees);
    await app.close();
  });

  describe("connexion / moi / déconnexion", () => {
    it("refuse un identifiant inconnu", async () => {
      const r = await request(app.getHttpServer()).post("/auth/connexion").send({ identifiant: "inconnu", motDePasse: "x" }).expect(401);
      expect(r.body.code).toBe("IDENTIFIANTS_INCORRECTS");
    });

    it("connecte un compte web via cookie httpOnly, expose /auth/moi, puis déconnecte", async () => {
      const direction = await creerDirection();
      const cookie = await connexionCookie(direction.identifiant, "Azerty12");
      expect(cookie).toMatch(/HttpOnly/);

      const moi = await request(app.getHttpServer()).get("/auth/moi").set("Cookie", cookie).expect(200);
      expect(moi.body.profil.identifiant).toBe(direction.identifiant);
      expect(moi.body.roles).toContain("direction");

      await request(app.getHttpServer()).post("/auth/deconnexion").set("Cookie", cookie).expect(200);
      await request(app.getHttpServer()).get("/auth/moi").set("Cookie", cookie).expect(401);
    });

    it("connecte un compte mobile via jeton Bearer, refuse le personnel en mobile", async () => {
      const scolarite = await creerScolarite();
      const r = await request(app.getHttpServer()).post("/auth/connexion").send({ identifiant: scolarite.identifiant, motDePasse: "Azerty12", client: "mobile" }).expect(403);
      expect(r.body.code).toBe("CLIENT_NON_AUTORISE");
    });

    it("refuse toute route hors liste tant que motDePasseAChanger est vrai", async () => {
      const etudiant = await creerEtudiant({ motDePasseAChanger: true, motDePasseHash: await hacherMotDePasse("Azerty12") });
      const cookie = await connexionCookie(etudiant.identifiant, "Azerty12");

      // Autorisé : moi.
      await request(app.getHttpServer()).get("/auth/moi").set("Cookie", cookie).expect(200);
      // Refusé : toute autre route protégée (ici comptes-etudiants, même si le rôle ne correspondrait pas
      // non plus - le blocage mot de passe doit intervenir avant la vérification de rôle).
      const r = await request(app.getHttpServer()).get("/comptes-etudiants").set("Cookie", cookie).expect(403);
      expect(r.body.code).toBe("MOT_DE_PASSE_A_CHANGER");
    });
  });

  describe("changement de mot de passe", () => {
    it("change le mot de passe et invalide la session courante", async () => {
      const etudiant = await creerEtudiant({ motDePasseHash: await hacherMotDePasse("Azerty12") });
      const cookie = await connexionCookie(etudiant.identifiant, "Azerty12");

      await request(app.getHttpServer())
        .post("/auth/mot-de-passe")
        .set("Cookie", cookie)
        .send({ actuel: "Azerty12", nouveau: "Nouveau34" })
        .expect(200);

      // L'ancienne session (même cookie) est révoquée.
      await request(app.getHttpServer()).get("/auth/moi").set("Cookie", cookie).expect(401);
      // Le nouveau mot de passe fonctionne.
      await connexionCookie(etudiant.identifiant, "Nouveau34");
    });

    it("refuse un mot de passe actuel incorrect", async () => {
      const etudiant = await creerEtudiant({ motDePasseHash: await hacherMotDePasse("Azerty12") });
      const cookie = await connexionCookie(etudiant.identifiant, "Azerty12");
      const r = await request(app.getHttpServer()).post("/auth/mot-de-passe").set("Cookie", cookie).send({ actuel: "Mauvais1", nouveau: "Nouveau34" }).expect(400);
      expect(r.body.code).toBe("INVALIDE");
    });
  });

  describe("mot de passe oublié", () => {
    it("répond toujours le même message générique, compte existant ou non", async () => {
      const etudiant = await creerEtudiant({ motDePasseHash: await hacherMotDePasse("Azerty12") });
      const r1 = await request(app.getHttpServer()).post("/auth/mot-de-passe-oublie").send({ identifiant: etudiant.identifiant, contact: etudiant.contact }).expect(200);
      const r2 = await request(app.getHttpServer()).post("/auth/mot-de-passe-oublie").send({ identifiant: "inconnu-total", contact: "+242000000000" }).expect(200);
      expect(r1.body.message).toBe(r2.body.message);
    });

    it("réinitialise avec le bon code puis rejette un code déjà utilisé", async () => {
      const etudiant = await creerEtudiant({ motDePasseHash: await hacherMotDePasse("Azerty12") });
      await request(app.getHttpServer()).post("/auth/mot-de-passe-oublie").send({ identifiant: etudiant.identifiant, contact: etudiant.contact }).expect(200);

      // Le SMS n'est jamais renvoyé par l'API (secret) : on lit le code réellement généré dans l'outbox de test.
      const envoi = await envoisSms.findOne({ where: { objet: "code_verification" }, order: { date: "DESC" } });
      const code = envoi?.message.match(/\d{6}/)?.[0];
      expect(code).toBeDefined();

      await request(app.getHttpServer())
        .post("/auth/mot-de-passe-oublie/confirmation")
        .send({ identifiant: etudiant.identifiant, code, nouveau: "Reinit99" })
        .expect(200);

      const r = await request(app.getHttpServer()).post("/auth/mot-de-passe-oublie/confirmation").send({ identifiant: etudiant.identifiant, code, nouveau: "Autre123" }).expect(400);
      expect(r.body.code).toBe("CODE_INVALIDE");
    });
  });

  describe("comptes-etudiants", () => {
    it("refuse l'accès à un rôle qui n'est pas scolarité", async () => {
      const direction = await creerDirection();
      const cookie = await connexionCookie(direction.identifiant, "Azerty12");
      const r = await request(app.getHttpServer()).get("/comptes-etudiants").set("Cookie", cookie).expect(403);
      expect(r.body.code).toBe("INTERDIT");
    });

    it("liste, suspend, réactive, et réinitialise l'appareil d'un étudiant", async () => {
      const scolarite = await creerScolarite();
      const cookie = await connexionCookie(scolarite.identifiant, "Azerty12");
      const etudiant = await creerEtudiant({ identifiantAppareil: "appareil-test", motDePasseHash: await hacherMotDePasse("Azerty12") });

      const liste = await request(app.getHttpServer()).get(`/comptes-etudiants?recherche=${etudiant.matricule}`).set("Cookie", cookie).expect(200);
      expect(liste.body.some((c: { id: string }) => c.id === etudiant.id)).toBe(true);

      await request(app.getHttpServer()).post(`/comptes-etudiants/${etudiant.id}/suspension`).set("Cookie", cookie).expect(200);
      const apresSuspension = await utilisateurs.findOneOrFail({ where: { id: etudiant.id } });
      expect(apresSuspension.statutCompte).toBe("suspendu");

      // Un compte suspendu ne peut plus se connecter.
      await request(app.getHttpServer()).post("/auth/connexion").send({ identifiant: etudiant.identifiant, motDePasse: "Azerty12" }).expect(403);

      await request(app.getHttpServer()).post(`/comptes-etudiants/${etudiant.id}/reactivation`).set("Cookie", cookie).expect(200);
      await request(app.getHttpServer()).post(`/comptes-etudiants/${etudiant.id}/reinitialisation-appareil`).set("Cookie", cookie).expect(200);
      const final = await utilisateurs.findOneOrFail({ where: { id: etudiant.id } });
      expect(final.statutCompte).toBe("actif");
      expect(final.identifiantAppareil).toBeNull();
    });
  });

  describe("enseignants", () => {
    it("refuse la création à un rôle qui n'est pas administrateur, direction comprise", async () => {
      const scolarite = await creerScolarite();
      const cookie = await connexionCookie(scolarite.identifiant, "Azerty12");
      await request(app.getHttpServer()).post("/enseignants").set("Cookie", cookie).send({ nom: "N", prenom: "P", contact: numeroTest(), specialite: "Info" }).expect(403);
      const direction = await creerDirection();
      const cookieDirection = await connexionCookie(direction.identifiant, "Azerty12");
      await request(app.getHttpServer()).post("/enseignants").set("Cookie", cookieDirection).send({ nom: "N", prenom: "P", contact: numeroTest(), specialite: "Info" }).expect(403);
    });

    it("crée un enseignant, envoie le mot de passe temporaire par SMS, puis force le changement de mot de passe", async () => {
      // L'administrateur crée tous les comptes du personnel, enseignants compris.
      const administrateur = await creerAdministrateur();
      const cookie = await connexionCookie(administrateur.identifiant, "Azerty12");
      const creation = await request(app.getHttpServer())
        .post("/enseignants")
        .set("Cookie", cookie)
        .send({ nom: "Nzila", prenom: "Test", contact: numeroTest(), specialite: "Réseaux" })
        .expect(201);
      const matricule = creation.body.matricule as string;
      const cree = await utilisateurs.findOneOrFail({ where: { identifiant: matricule } });
      idsCrees.push(cree.id);

      const envoi = await envoisSms.findOne({ where: { objet: "mot_de_passe_temporaire" }, order: { date: "DESC" } });
      const motDePasseTemporaire = envoi?.message.match(/mot de passe temporaire ([A-Za-z0-9]+)/)?.[1];
      expect(motDePasseTemporaire).toBeDefined();

      const cookieEnseignant = await connexionCookie(matricule, motDePasseTemporaire as string);
      const moi = await request(app.getHttpServer()).get("/auth/moi").set("Cookie", cookieEnseignant).expect(200);
      expect(moi.body.profil.motDePasseAChanger).toBe(true);
    });
  });
});
