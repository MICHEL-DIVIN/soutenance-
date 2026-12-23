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
import { aujourdhui } from "../src/common/util/dates.js";
import { SystemeService } from "../src/systeme/systeme.service.js";
import { chiffrerOctets } from "../src/common/util/chiffrement.js";
import { lireSauvegarde, restaurer, type Sauvegarde } from "../src/database/restauration.js";

/** Gestion du système par l'administrateur : journal, paramètres, connexions,
 * surveillance, sauvegarde et archivage. */
describe("Administrateur : gestion du système (e2e)", () => {
  let app: INestApplication;
  let dataSource: DataSource;
  let utilisateurs: Repository<UtilisateurEntity>;
  const idsUtilisateurs: string[] = [];
  const idsAnnees: string[] = [];

  let cookieAdmin: string;
  let cookieDirection: string;
  let enseignant: EnseignantEntity;

  const http = () => request(app.getHttpServer());
  const suffixe = () => `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;

  async function connexion(identifiant: string, motDePasse = "Azerty12"): Promise<request.Response> {
    return http().post("/auth/connexion").send({ identifiant, motDePasse });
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

  const base = async () => ({ id: genererId("usr"), nom: "Test", contact: numeroTest(), statutCompte: "actif" as const, motDePasseHash: await hacherMotDePasse("Azerty12") });

  async function creerAnnee(debut: number): Promise<string> {
    const id = genererId("ann");
    await dataSource.query(`INSERT INTO "annees_academiques" ("id", "libelle", "dateDebut", "dateFin") VALUES ($1, $2, $3, $4)`, [id, `E2E-SYS-${debut}-${suffixe()}`, `${debut}-10-01`, `${debut + 1}-07-31`]);
    idsAnnees.push(id);
    return id;
  }

  beforeAll(async () => {
    app = await creerAppDeTest();
    dataSource = app.get<DataSource>(getDataSourceToken());
    utilisateurs = dataSource.getRepository(UtilisateurEntity);
    const admin = await enregistrer(utilisateurs.manager.create(AdministrateurEntity, { ...(await base()), identifiant: `e2e_sys_admin_${suffixe()}`, prenom: "Admin" }));
    const direction = await enregistrer(utilisateurs.manager.create(PersonnelAdministratifEntity, { ...(await base()), identifiant: `e2e_sys_dir_${suffixe()}`, prenom: "Direction", fonction: "Direction" }));
    enseignant = await enregistrer(utilisateurs.manager.create(EnseignantEntity, { ...(await base()), identifiant: `e2e_sys_ens_${suffixe()}`, prenom: "Enseignant", specialite: "Réseaux" }));
    cookieAdmin = await cookieDe(admin.identifiant);
    cookieDirection = await cookieDe(direction.identifiant);
  });

  afterAll(async () => {
    // Le paramètre touché par le test revient à la configuration du serveur, quoi qu'il arrive.
    await dataSource.query(`DELETE FROM "parametres" WHERE "cle" = 'sms_expediteur'`);
    if (idsUtilisateurs.length) await utilisateurs.delete(idsUtilisateurs);
    if (idsAnnees.length) await dataSource.query(`DELETE FROM "annees_academiques" WHERE "id" = ANY($1)`, [idsAnnees]);
    await app.close();
  });

  it("toutes les routes du système sont réservées au administrateur", async () => {
    const cookieEnseignant = await cookieDe(enseignant.identifiant);
    for (const route of ["/administration/journal", "/administration/parametres", "/administration/surveillance", "/administration/sauvegarde", "/administration/sauvegardes", "/administration/annees"]) {
      await http().get(route).set("Cookie", cookieDirection).expect(403);
      await http().get(route).set("Cookie", cookieEnseignant).expect(403);
    }
    await http().get("/administration/journal").expect(401);
  });

  it("Chaque action sensible est inscrite au journal, qui ne se modifie ni ne s'efface (RG41)", async () => {
    await http().post(`/administration/comptes/${enseignant.id}/suspension`).set("Cookie", cookieAdmin).expect(200);
    await http().post(`/administration/comptes/${enseignant.id}/reactivation`).set("Cookie", cookieAdmin).expect(200);
    // La division des affaires pédagogiques donne un rôle (RG39) : tracé lui aussi.
    await http().patch(`/enseignants/${enseignant.id}`).set("Cookie", cookieDirection).send({ roleAdministratif: "Gestionnaire de scolarité" }).expect(200);
    await http().patch(`/enseignants/${enseignant.id}`).set("Cookie", cookieDirection).send({ roleAdministratif: null }).expect(200);

    const journal = await http().get("/administration/journal").query({ recherche: enseignant.identifiant }).set("Cookie", cookieAdmin).expect(200);
    const actions = (journal.body as { action: string; details: string | null }[]).map((l) => l.action);
    expect(actions).toEqual(expect.arrayContaining(["compte_suspendu", "compte_reactive", "role_modifie"]));
    const role = (journal.body as { action: string; auteur: string; details: string | null }[]).find((l) => l.action === "role_modifie" && l.details === "aucun → division de la scolarité et des examens");
    expect(role?.auteur).toContain("e2e_sys_dir_");

    const filtre = await http().get("/administration/journal").query({ action: "compte_suspendu", recherche: enseignant.identifiant }).set("Cookie", cookieAdmin).expect(200);
    expect((filtre.body as { action: string }[]).every((l) => l.action === "compte_suspendu")).toBe(true);

    await expect(dataSource.query(`UPDATE "journal_actions" SET "details" = 'falsifié'`)).rejects.toThrow(/ne se modifie pas/);
    await expect(dataSource.query(`DELETE FROM "journal_actions"`)).rejects.toThrow(/ne se modifie pas/);
  });

  it("Un paramètre saisi remplace la configuration du serveur, et revient à elle une fois effacé (RG42)", async () => {
    const avant = await http().get("/administration/parametres").set("Cookie", cookieAdmin).expect(200);
    expect((avant.body.parametres as { cle: string }[]).map((p) => p.cle)).toEqual(["geofence", "campus_lat", "campus_lng", "campus_rayon", "campus_precision", "sms_expediteur"]);
    expect(JSON.stringify(avant.body)).not.toMatch(/SECRET|CLE_CHIFFREMENT/);

    const modifie = await http().patch("/administration/parametres").set("Cookie", cookieAdmin).send({ sms_expediteur: "EdukaTest" }).expect(200);
    const sms = (modifie.body.parametres as { cle: string; valeur: string; source: string; modifiePar: string }[]).find((p) => p.cle === "sms_expediteur");
    expect(sms).toMatchObject({ valeur: "EdukaTest", source: "plateforme" });
    const journal = await http().get("/administration/journal").query({ action: "parametre_modifie" }).set("Cookie", cookieAdmin).expect(200);
    expect((journal.body as { details: string }[])[0].details).toContain("EdukaTest");

    // Valeurs refusées : rien n'est écrit.
    await http().patch("/administration/parametres").set("Cookie", cookieAdmin).send({ campus_rayon: 5 }).expect(400);
    await http().patch("/administration/parametres").set("Cookie", cookieAdmin).send({ campus_precision: 150 }).expect(400);
    await http().patch("/administration/parametres").set("Cookie", cookieAdmin).send({ campus_lat: 120 }).expect(400);
    await http().patch("/administration/parametres").set("Cookie", cookieAdmin).send({ sms_expediteur: "Un nom bien trop long" }).expect(400);
    await http().patch("/administration/parametres").set("Cookie", cookieAdmin).send({ geofence: "peut-etre" }).expect(400);

    const efface = await http().patch("/administration/parametres").set("Cookie", cookieAdmin).send({ sms_expediteur: null }).expect(200);
    expect((efface.body.parametres as { cle: string; source: string }[]).find((p) => p.cle === "sms_expediteur")?.source).toBe("serveur");

    // Enregistrer un seul réglage laisse les autres en place (le rayon ne revient pas à la valeur du serveur).
    await http().patch("/administration/parametres").set("Cookie", cookieAdmin).send({ campus_rayon: 40, campus_precision: 25 }).expect(200);
    const position = await http().patch("/administration/parametres").set("Cookie", cookieAdmin).send({ campus_lat: -4.27, campus_lng: 15.25 }).expect(200);
    const valeurs = Object.fromEntries((position.body.parametres as { cle: string; valeur: unknown }[]).map((p) => [p.cle, p.valeur]));
    expect(valeurs).toMatchObject({ campus_rayon: 40, campus_precision: 25, campus_lat: -4.27, campus_lng: 15.25 });
    await http().patch("/administration/parametres").set("Cookie", cookieAdmin).send({ campus_rayon: null, campus_precision: null, campus_lat: null, campus_lng: null }).expect(200);
  });

  it("Voir et fermer les sessions d'un compte, une à une ou toutes", async () => {
    const cookie1 = await cookieDe(enseignant.identifiant);
    const sessions = await http().get(`/administration/comptes/${enseignant.id}/sessions`).set("Cookie", cookieAdmin).expect(200);
    expect(sessions.body.length).toBeGreaterThanOrEqual(1);
    expect(JSON.stringify(sessions.body)).not.toMatch(/token|jeton/i);
    for (const s of sessions.body as { id: string }[]) {
      await http().delete(`/administration/comptes/${enseignant.id}/sessions/${s.id}`).set("Cookie", cookieAdmin).expect(200);
    }
    await http().get("/auth/moi").set("Cookie", cookie1).expect(401);
    await http().delete(`/administration/comptes/${enseignant.id}/sessions/ses_inexistante`).set("Cookie", cookieAdmin).expect(404);

    const cookie2 = await cookieDe(enseignant.identifiant);
    const cookie3 = await cookieDe(enseignant.identifiant);
    await http().post(`/administration/comptes/${enseignant.id}/deconnexion`).set("Cookie", cookieAdmin).expect(200);
    await http().get("/auth/moi").set("Cookie", cookie2).expect(401);
    await http().get("/auth/moi").set("Cookie", cookie3).expect(401);
  });

  it("Réinitialiser le mot de passe d'un enseignant (RG43), jamais celui d'un étudiant ou d'un administrateur", async () => {
    const cookie = await cookieDe(enseignant.identifiant);
    await http().post(`/administration/comptes/${enseignant.id}/mot-de-passe`).set("Cookie", cookieAdmin).expect(200);
    await http().get("/auth/moi").set("Cookie", cookie).expect(401);
    expect((await connexion(enseignant.identifiant)).status).toBe(401);

    const envoi = await dataSource.getRepository(EnvoiSmsEntity).findOne({ where: { objet: "mot_de_passe_temporaire" }, order: { date: "DESC" } });
    expect(envoi?.message).toContain(enseignant.identifiant);
    const temporaire = envoi?.message.match(/mot de passe temporaire ([A-Za-z0-9]+)/)?.[1];
    const nouveauCookie = await cookieDe(enseignant.identifiant, temporaire);
    const moi = await http().get("/auth/moi").set("Cookie", nouveauCookie).expect(200);
    expect(moi.body.profil.motDePasseAChanger).toBe(true);

    const etudiant = await enregistrer(utilisateurs.manager.create(EtudiantEntity, { ...(await base()), identifiant: `e2e_sys_etu_${suffixe()}`, prenom: "Etudiant", matricule: `E2E-SYS-${randomInt(1e9)}`, dateNaissance: "2004-01-01" }));
    await http().post(`/administration/comptes/${etudiant.id}/mot-de-passe`).set("Cookie", cookieAdmin).expect(409);
    const autreAdmin = await enregistrer(utilisateurs.manager.create(AdministrateurEntity, { ...(await base()), identifiant: `e2e_sys_admin2_${suffixe()}`, prenom: "Admin2" }));
    await http().post(`/administration/comptes/${autreAdmin.id}/mot-de-passe`).set("Cookie", cookieAdmin).expect(409);
  });

  it("La surveillance montre le serveur, la base, la file des SMS et les traitements, sans numéro ni contenu de SMS", async () => {
    const r = await http().get("/administration/surveillance").set("Cookie", cookieAdmin).expect(200);
    expect(r.body.base.ok).toBe(true);
    expect(r.body.serveur.versionNode).toMatch(/^v\d+/);
    expect((r.body.traitements as { cle: string }[]).map((t) => t.cle)).toEqual(["cloture_seances", "file_sms", "rappels", "purge", "conservation", "sauvegarde"]);
    expect(typeof r.body.sms.enAttente).toBe("number");
    for (const e of r.body.sms.derniersEchecs as Record<string, unknown>[]) {
      expect(e).not.toHaveProperty("message");
      expect(e).not.toHaveProperty("destinataire");
    }
    const relance = await http().post("/administration/sms/relance").set("Cookie", cookieAdmin).expect(200);
    expect(typeof relance.body.relances).toBe("number");
  });

  it("La sauvegarde est un fichier JSON de toutes les tables, sans sessions ni codes", async () => {
    const r = await http().get("/administration/sauvegarde").set("Cookie", cookieAdmin).buffer(true).parse((res, fin) => {
      const morceaux: Buffer[] = [];
      res.on("data", (m: Buffer) => morceaux.push(m));
      res.on("end", () => fin(null, Buffer.concat(morceaux).toString("utf-8")));
    });
    expect(r.status).toBe(200);
    expect(r.headers["content-disposition"]).toMatch(/attachment; filename="eduka-sauvegarde-.*\.json"/);
    const sauvegarde = JSON.parse(r.body as string) as { application: string; schema: string; tables: Record<string, unknown[]> };
    expect(sauvegarde.application).toBe("eduKa");
    expect(sauvegarde.schema).toMatch(/^AlignementStructureMemoire/);
    expect(Object.keys(sauvegarde.tables)).toEqual(expect.arrayContaining(["utilisateurs", "presences", "journal_actions"]));
    for (const exclue of ["sessions", "codes_verification", "jetons_push", "migrations"]) expect(sauvegarde.tables).not.toHaveProperty(exclue);
  });

  it("RG45 : la sauvegarde automatique du jour est déposée une fois, listée et téléchargeable", async () => {
    const systeme = app.get(SystemeService);
    const a3h = new Date();
    a3h.setHours(3, 0, 0, 0);
    expect(["faite", "deja_faite"]).toContain(await systeme.sauvegardeAutomatique(a3h));
    expect(await systeme.sauvegardeAutomatique(a3h)).toBe("deja_faite");

    const liste = await http().get("/administration/sauvegardes").set("Cookie", cookieAdmin).expect(200);
    const jour = aujourdhui();
    expect((liste.body as { date: string }[])[0].date).toBe(jour);

    const r = await http().get(`/administration/sauvegardes/${jour}`).set("Cookie", cookieAdmin).buffer(true).parse((res, fin) => {
      const morceaux: Buffer[] = [];
      res.on("data", (m: Buffer) => morceaux.push(m));
      res.on("end", () => fin(null, Buffer.concat(morceaux).toString("utf-8")));
    });
    expect(r.status).toBe(200);
    expect(r.headers["content-disposition"]).toContain(`eduka-sauvegarde-${jour}.json`);
    expect((JSON.parse(r.body as string) as { application: string }).application).toBe("eduKa");

    await http().get("/administration/sauvegardes/2020-01-01").set("Cookie", cookieAdmin).expect(404);
    await http().get(`/administration/sauvegardes/${jour}`).set("Cookie", cookieDirection).expect(403);
    const journal = await http().get("/administration/journal").query({ action: "sauvegarde_automatique" }).set("Cookie", cookieAdmin).expect(200);
    expect((journal.body as { auteur: string; cible: string }[])[0]).toMatchObject({ auteur: "système", cible: jour });
  });

  it("Seule une année terminée s'archive ; archivée, elle ne se modifie plus (RG44)", async () => {
    const passee = await creerAnnee(1900 + randomInt(90));
    const future = await creerAnnee(2100 + randomInt(90));

    await http().post(`/administration/annees/${future}/archivage`).set("Cookie", cookieAdmin).expect(409);
    const archivee = await http().post(`/administration/annees/${passee}/archivage`).set("Cookie", cookieAdmin).expect(200);
    expect(archivee.body.archiveeLe).toBeTruthy();
    await http().post(`/administration/annees/${passee}/archivage`).set("Cookie", cookieAdmin).expect(409);
    await http().post(`/administration/annees/inexistante/archivage`).set("Cookie", cookieAdmin).expect(404);

    const annees = await http().get("/administration/annees").set("Cookie", cookieAdmin).expect(200);
    expect((annees.body as { id: string; terminee: boolean }[]).find((a) => a.id === passee)?.terminee).toBe(true);

    // La division des affaires pédagogiques ne peut plus rien écrire sur l'année archivée.
    const annee = (annees.body as { id: string; dateDebut: string }[]).find((a) => a.id === passee)!;
    const semestre = { semestreId: "sem_S9", dateDebut: annee.dateDebut, dateFin: annee.dateDebut };
    const refus = await http().post(`/annees/${passee}/semestres`).set("Cookie", cookieDirection).send(semestre).expect(409);
    expect(refus.body.erreur).toMatch(/archivée/);
    await http().patch(`/annees/${passee}`).set("Cookie", cookieDirection).send({ libelle: "Renommée" }).expect(409);
  });

  // En dernier : la restauration vide puis recharge toute la base, sessions comprises.
  it("RG45 : une sauvegarde, même chiffrée, se restaure à l'identique ; la base doit être au même schéma", async () => {
    const systeme = app.get(SystemeService);
    const tri = (lignes: unknown[]) => lignes.map((l) => JSON.stringify(l)).sort();
    const avant = JSON.parse((await systeme.sauvegarde(null)).contenu) as Sauvegarde;
    expect(lireSauvegarde(chiffrerOctets(Buffer.from(JSON.stringify(avant))))).toEqual(avant);
    expect(() => lireSauvegarde(Buffer.from("pas une sauvegarde"))).toThrow(/illisible/);

    await expect(restaurer(dataSource, avant, { remplacer: false })).rejects.toThrow(/--remplacer/);
    await expect(restaurer(dataSource, { ...avant, schema: "InitSchema1790072266681" }, { remplacer: true })).rejects.toThrow(/Versions différentes/);
    const resultat = await restaurer(dataSource, avant, { remplacer: true, auteur: "test e2e" });
    expect(resultat.tables).toBe(Object.keys(avant.tables).length);

    const apres = JSON.parse((await systeme.sauvegarde(null)).contenu) as Sauvegarde;
    for (const table of Object.keys(avant.tables).filter((t) => t !== "journal_actions")) expect(tri(apres.tables[table]), table).toEqual(tri(avant.tables[table]));
    const idsAvant = new Set(avant.tables.journal_actions.map((l) => l.id));
    expect(tri(apres.tables.journal_actions.filter((l) => idsAvant.has(l.id)))).toEqual(tri(avant.tables.journal_actions));
    expect(apres.tables.journal_actions).toEqual(expect.arrayContaining([expect.objectContaining({ action: "sauvegarde_restauree", auteur: "test e2e" })]));
    expect(await dataSource.query(`SELECT 1 FROM "sessions"`)).toEqual([]);
    // Deux sauvegardes complètes et une restauration : plus que les 15 s par défaut sur une machine chargée.
  }, 60_000);
});
