import { INestApplication } from "@nestjs/common";
import { getDataSourceToken } from "@nestjs/typeorm";
import request from "supertest";
import { randomInt } from "node:crypto";
import type { DataSource, Repository } from "typeorm";
import { creerAppDeTest } from "./utils/creer-app.js";
import { numeroTest } from "./utils/numeros.js";
import { UtilisateurEntity } from "../src/identity/entities/utilisateur.entity.js";
import { AdministrateurEntity } from "../src/identity/entities/administrateur.entity.js";
import { PersonnelAdministratifEntity } from "../src/identity/entities/personnel-administratif.entity.js";
import { EnseignantEntity } from "../src/identity/entities/enseignant.entity.js";
import { EtudiantEntity } from "../src/identity/entities/etudiant.entity.js";
import { EnvoiSmsEntity } from "../src/auth/entities/envoi-sms.entity.js";
import { hacherMotDePasse } from "../src/auth/securite.js";
import { genererId } from "../src/common/util/id-generator.js";

/** Administrateur et expiration annuelle du compte étudiant (RG-COMPTE-EXP). */
describe("Administrateur et expiration des comptes (e2e)", () => {
  let app: INestApplication;
  let dataSource: DataSource;
  let utilisateurs: Repository<UtilisateurEntity>;
  const idsUtilisateurs: string[] = [];
  const nettoyage: { inscriptions: string[]; annees: string[]; classes: string[]; parcours: string[]; filieres: string[]; cycles: string[]; salles: string[] } = { inscriptions: [], annees: [], classes: [], parcours: [], filieres: [], cycles: [], salles: [] };

  let admin: AdministrateurEntity;
  let cookieAdmin: string;

  const http = () => request(app.getHttpServer());
  const suffixe = () => `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;

  async function connexion(identifiant: string, motDePasse = "Azerty12", client?: "mobile"): Promise<request.Response> {
    return http().post("/auth/connexion").send(client ? { identifiant, motDePasse, client } : { identifiant, motDePasse });
  }

  async function cookieDe(identifiant: string, motDePasse = "Azerty12"): Promise<string> {
    const r = await connexion(identifiant, motDePasse);
    expect(r.status).toBe(200);
    const cookie = r.headers["set-cookie"];
    return (Array.isArray(cookie) ? cookie[0] : cookie) as string;
  }

  async function enregistrer<T extends UtilisateurEntity>(entite: T): Promise<T> {
    await utilisateurs.manager.save(entite);
    idsUtilisateurs.push(entite.id);
    return entite;
  }

  beforeAll(async () => {
    app = await creerAppDeTest();
    dataSource = app.get<DataSource>(getDataSourceToken());
    utilisateurs = dataSource.getRepository(UtilisateurEntity);
    admin = await enregistrer(
      utilisateurs.manager.create(AdministrateurEntity, {
        id: genererId("usr"), identifiant: `e2e_admin_${suffixe()}`, nom: "Test", prenom: "Admin",
        contact: numeroTest(), statutCompte: "actif", motDePasseHash: await hacherMotDePasse("Azerty12"),
      }),
    );
    cookieAdmin = await cookieDe(admin.identifiant);
  });

  afterAll(async () => {
    if (nettoyage.inscriptions.length) await dataSource.query(`DELETE FROM "inscriptions" WHERE "id" = ANY($1)`, [nettoyage.inscriptions]);
    if (idsUtilisateurs.length) await utilisateurs.delete(idsUtilisateurs);
    if (nettoyage.classes.length) await dataSource.query(`DELETE FROM "classes" WHERE "id" = ANY($1)`, [nettoyage.classes]);
    if (nettoyage.parcours.length) await dataSource.query(`DELETE FROM "semestres_annees" WHERE "semestreId" IN (SELECT "id" FROM "semestres" WHERE "parcoursId" = ANY($1))`, [nettoyage.parcours]);
    if (nettoyage.parcours.length) await dataSource.query(`DELETE FROM "semestres" WHERE "parcoursId" = ANY($1)`, [nettoyage.parcours]);
    if (nettoyage.salles.length) await dataSource.query(`DELETE FROM "salles" WHERE "id" = ANY($1)`, [nettoyage.salles]);
    if (nettoyage.parcours.length) await dataSource.query(`DELETE FROM "parcours" WHERE "id" = ANY($1)`, [nettoyage.parcours]);
    if (nettoyage.filieres.length) await dataSource.query(`DELETE FROM "filieres" WHERE "id" = ANY($1)`, [nettoyage.filieres]);
    if (nettoyage.cycles.length) await dataSource.query(`DELETE FROM "cycles" WHERE "id" = ANY($1)`, [nettoyage.cycles]);
    if (nettoyage.annees.length) await dataSource.query(`DELETE FROM "annees_academiques" WHERE "id" = ANY($1)`, [nettoyage.annees]);
    await app.close();
  });

  describe("Droits de l'administrateur", () => {
    it("se connecte sur le web avec le seul rôle administrateur, jamais sur le mobile", async () => {
      const moi = await http().get("/auth/moi").set("Cookie", cookieAdmin).expect(200);
      expect(moi.body.roles).toEqual(["administrateur"]);
      expect(moi.body.profil.type).toBe("administrateur");
      const mobile = await connexion(admin.identifiant, "Azerty12", "mobile");
      expect(mobile.status).toBe(403);
      expect(mobile.body.code).toBe("CLIENT_NON_AUTORISE");
    });

    it("n'a aucun droit sur le métier (étudiants, emploi du temps, séances)", async () => {
      await http().get("/etudiants").set("Cookie", cookieAdmin).expect(403);
      // Les comptes enseignants relèvent de l'administrateur (il les crée) ; la structure académique, non.
      await http().get("/enseignants").set("Cookie", cookieAdmin).expect(200);
      await http().post("/cycles").set("Cookie", cookieAdmin).send({ nom: "Interdit" }).expect(403);
    });

    it("les autres rôles n'ont pas accès à l'administration", async () => {
      const direction = await enregistrer(
        utilisateurs.manager.create(PersonnelAdministratifEntity, {
          id: genererId("usr"), identifiant: `e2e_admin_dir_${suffixe()}`, nom: "Test", prenom: "Direction",
          contact: numeroTest(), fonction: "Direction", statutCompte: "actif", motDePasseHash: await hacherMotDePasse("Azerty12"),
        }),
      );
      const cookie = await cookieDe(direction.identifiant);
      await http().get("/administration/comptes").set("Cookie", cookie).expect(403);
      await http().post("/administration/personnel").set("Cookie", cookie).send({ nom: "N", prenom: "P", contact: numeroTest(), fonction: "Direction" }).expect(403);
    });

    it("Liste tous les comptes, avec type et rôles", async () => {
      const r = await http().get(`/administration/comptes?recherche=${admin.identifiant}`).set("Cookie", cookieAdmin).expect(200);
      expect(r.body).toHaveLength(1);
      expect(r.body[0]).toMatchObject({ id: admin.id, type: "administrateur", roles: ["administrateur"], statutCompte: "actif", expire: false });
      expect(r.body[0].motDePasseHash).toBeUndefined();
    });

    it("Crée un compte de la division de la scolarité, mot de passe temporaire par SMS, changement forcé", async () => {
      await http().post("/administration/personnel").set("Cookie", cookieAdmin).send({ nom: "Mabiala", prenom: "Test", contact: numeroTest(), fonction: "Comptable" }).expect(400);
      const creation = await http()
        .post("/administration/personnel")
        .set("Cookie", cookieAdmin)
        .send({ nom: "Mabiala", prenom: "Test", contact: numeroTest(), fonction: "Gestionnaire de scolarité" })
        .expect(201);
      const identifiant = creation.body.identifiant as string;
      expect(identifiant).toMatch(/^PERS-\d{4}$/);
      const cree = await utilisateurs.findOneOrFail({ where: { identifiant } });
      idsUtilisateurs.push(cree.id);

      const envoi = await dataSource.getRepository(EnvoiSmsEntity).findOne({ where: { objet: "mot_de_passe_temporaire" }, order: { date: "DESC" } });
      const motDePasse = envoi?.message.match(/mot de passe temporaire ([A-Za-z0-9]+)/)?.[1];
      expect(envoi?.message).toContain(identifiant);
      const cookie = await cookieDe(identifiant, motDePasse as string);
      const moi = await http().get("/auth/moi").set("Cookie", cookie).expect(200);
      expect(moi.body.roles).toEqual(["scolarite"]);
      expect(moi.body.profil.motDePasseAChanger).toBe(true);
    });

    it("Donne puis retire un rôle administratif à un enseignant, effet immédiat", async () => {
      const ens = await enregistrer(
        utilisateurs.manager.create(EnseignantEntity, {
          id: genererId("usr"), identifiant: `e2e_admin_ens_${suffixe()}`, matricule: `E2E-${suffixe()}`, nom: "Enseignant", prenom: "Test",
          contact: numeroTest(), specialite: "Info", statutCompte: "actif", motDePasseHash: await hacherMotDePasse("Azerty12"),
        }),
      );
      const cookieEns = await cookieDe(ens.identifiant);
      const donne = await http().patch(`/administration/enseignants/${ens.id}/role`).set("Cookie", cookieAdmin).send({ roleAdministratif: "Direction" }).expect(200);
      expect(donne.body.roles).toEqual(["enseignant", "direction"]);
      expect((await http().get("/auth/moi").set("Cookie", cookieEns).expect(200)).body.roles).toEqual(["enseignant", "direction"]);

      await http().patch(`/administration/enseignants/${ens.id}/role`).set("Cookie", cookieAdmin).send({ roleAdministratif: null }).expect(200);
      expect((await http().get("/auth/moi").set("Cookie", cookieEns).expect(200)).body.roles).toEqual(["enseignant"]);
      await http().patch(`/administration/enseignants/${admin.id}/role`).set("Cookie", cookieAdmin).send({ roleAdministratif: "Direction" }).expect(404);
    });

    it("Suspend un compte (sessions coupées) puis le réactive ; un administrateur ne se suspend pas", async () => {
      const ens = await enregistrer(
        utilisateurs.manager.create(EnseignantEntity, {
          id: genererId("usr"), identifiant: `e2e_admin_susp_${suffixe()}`, matricule: `E2E-${suffixe()}`, nom: "Enseignant", prenom: "Suspendu",
          contact: numeroTest(), specialite: "Info", statutCompte: "actif", motDePasseHash: await hacherMotDePasse("Azerty12"),
        }),
      );
      const cookieEns = await cookieDe(ens.identifiant);
      await http().post(`/administration/comptes/${ens.id}/suspension`).set("Cookie", cookieAdmin).expect(200);
      await http().get("/auth/moi").set("Cookie", cookieEns).expect(401);
      expect((await connexion(ens.identifiant)).body.code).toBe("COMPTE_SUSPENDU");

      await http().post(`/administration/comptes/${ens.id}/reactivation`).set("Cookie", cookieAdmin).expect(200);
      await cookieDe(ens.identifiant);

      await http().post(`/administration/comptes/${admin.id}/suspension`).set("Cookie", cookieAdmin).expect(409);
    });
  });

  describe("RG-COMPTE-EXP : le compte étudiant expire avec son année d'inscription", () => {
    it("refuse la connexion après la fin de l'année, la réinscription rouvre le compte", async () => {
      // Années très loin dans le passé et dans le futur : jamais en chevauchement avec les vraies années de la base.
      const passe = 1900 + randomInt(0, 80);
      const futur = 2100 + randomInt(0, 80);
      // Structure LMD minimale : cycle, filière, parcours qui couvre la Licence 1 (catalogue fixe « niv_L1 »).
      const cycleId = genererId("cyc");
      await dataSource.query(`INSERT INTO "cycles" ("id", "nom") VALUES ($1, $2)`, [cycleId, `Exp ${suffixe()}`]);
      nettoyage.cycles.push(cycleId);
      const filiereId = genererId("fil");
      await dataSource.query(`INSERT INTO "filieres" ("id", "nom", "code", "cycleId") VALUES ($1, $2, $3, $4)`, [filiereId, `Exp ${suffixe()}`, `EXP${randomInt(0, 99999)}`, cycleId]);
      nettoyage.filieres.push(filiereId);
      const parcoursId = genererId("par");
      await dataSource.query(`INSERT INTO "parcours" ("id", "nom", "troncCommun", "filiereId") VALUES ($1, 'Exp', true, $2)`, [parcoursId, filiereId]);
      await dataSource.query(`INSERT INTO "semestres" ("id", "numero", "type", "parcoursId") VALUES ($1, 1, 'impair', $3), ($2, 2, 'pair', $3)`, [genererId("sem"), genererId("sem"), parcoursId]);
      nettoyage.parcours.push(parcoursId);
      const salleId = genererId("sal");
      await dataSource.query(`INSERT INTO "salles" ("id", "nom", "capacite", "batiment") VALUES ($1, $2, 30, 'A')`, [salleId, `Exp ${suffixe()}`]);
      nettoyage.salles.push(salleId);
      const classeId = genererId("cls");
      await dataSource.query(`INSERT INTO "classes" ("id", "nom", "parcoursId", "niveauId", "salleId") VALUES ($1, $2, $3, 'niv_L1', $4)`, [classeId, `L1 Exp ${suffixe()}`, parcoursId, salleId]);
      nettoyage.classes.push(classeId);
      const annee = async (debut: number) => {
        const id = genererId("ann");
        await dataSource.query(`INSERT INTO "annees_academiques" ("id", "libelle", "dateDebut", "dateFin") VALUES ($1, $2, $3, $4)`, [id, `E2E-EXP-${debut}-${suffixe()}`, `${debut}-10-01`, `${debut + 1}-07-31`]);
        nettoyage.annees.push(id);
        return id;
      };
      const inscrire = async (etudiantId: string, anneeId: string, dateInscription: string) => {
        const id = genererId("ins");
        await dataSource.query(`INSERT INTO "inscriptions" ("id", "etudiantId", "classeId", "anneeId", "dateInscription", "statut") VALUES ($1, $2, $3, $4, $5, 'actif')`, [id, etudiantId, classeId, anneeId, dateInscription]);
        nettoyage.inscriptions.push(id);
      };

      const etudiant = await enregistrer(
        utilisateurs.manager.create(EtudiantEntity, {
          id: genererId("usr"), identifiant: `e2e_exp_${suffixe()}`, matricule: `EXP-${suffixe()}`, nom: "Étudiant", prenom: "Expiré",
          contact: numeroTest(), dateNaissance: "2002-01-01", statutCompte: "actif", motDePasseHash: await hacherMotDePasse("Azerty12"),
        }),
      );
      await inscrire(etudiant.id, await annee(passe), `${passe}-10-01`);

      const refus = await connexion(etudiant.identifiant);
      expect(refus.status).toBe(403);
      expect(refus.body.code).toBe("COMPTE_EXPIRE");
      const liste = await http().get(`/administration/comptes?recherche=${etudiant.identifiant}`).set("Cookie", cookieAdmin).expect(200);
      expect(liste.body[0]).toMatchObject({ statutCompte: "actif", expire: true });

      await inscrire(etudiant.id, await annee(futur), `${futur}-10-01`);
      await cookieDe(etudiant.identifiant);
      const apres = await http().get(`/administration/comptes?recherche=${etudiant.identifiant}`).set("Cookie", cookieAdmin).expect(200);
      expect(apres.body[0].expire).toBe(false);
    });
  });
});
