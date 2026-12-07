import { INestApplication } from "@nestjs/common";
import { getDataSourceToken } from "@nestjs/typeorm";
import request from "supertest";
import type { DataSource, Repository } from "typeorm";
import { creerAppDeTest } from "./utils/creer-app.js";
import { PersonnelAdministratifEntity } from "../src/identity/entities/personnel-administratif.entity.js";
import { UtilisateurEntity } from "../src/identity/entities/utilisateur.entity.js";
import { EtudiantEntity } from "../src/identity/entities/etudiant.entity.js";
import { hacherMotDePasse } from "../src/auth/securite.js";
import { genererId } from "../src/common/util/id-generator.js";

function formatDate(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
function ajouterJours(base: Date, n: number): Date {
  const d = new Date(base);
  d.setDate(d.getDate() + n);
  return d;
}
const AUJOURDHUI = new Date();
const SUFFIXE = Date.now().toString().slice(-6);
/** Numéros propres à ce run : la base de test est partagée entre les fichiers e2e. */
const tel = (n: number) => `+24206${SUFFIXE}${n}`;

/**
 * CU9 (import de la liste de la secrétaire) et CU24 (activation par matricule seul, immédiate).
 * Toutes les requêtes d'import passent `anneeId` : d'autres fichiers e2e créent aussi des années « en cours ».
 */
describe("Import des inscriptions et activation validée (e2e)", () => {
  let app: INestApplication;
  let dataSource: DataSource;
  let utilisateurs: Repository<UtilisateurEntity>;
  let etudiants: Repository<EtudiantEntity>;
  const idsUtilisateurs: string[] = [];
  const idsDepartements: string[] = [];
  const idsClasses: string[] = [];
  const idsAnnees: string[] = [];
  let classeNom: string;
  let anneeId: string;
  let anneeSuivanteId: string;
  let cookieScolarite: string;

  async function creerCompte(fonction: "Direction" | "Gestionnaire de scolarité"): Promise<string> {
    const p = utilisateurs.manager.create(PersonnelAdministratifEntity, {
      id: genererId("usr"),
      identifiant: `e2e_imp_${fonction === "Direction" ? "dir" : "scol"}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      nom: "Test",
      prenom: fonction,
      contact: null,
      fonction,
      statutCompte: "actif",
      motDePasseHash: await hacherMotDePasse("Azerty12"),
    });
    await utilisateurs.manager.save(p);
    idsUtilisateurs.push(p.id);
    const r = await request(app.getHttpServer()).post("/auth/connexion").send({ identifiant: p.identifiant, motDePasse: "Azerty12" }).expect(200);
    const cookie = r.headers["set-cookie"];
    return (Array.isArray(cookie) ? cookie[0] : cookie) as string;
  }

  const csv = (...lignes: string[]) => Buffer.from(["nom;prenom;date_naissance;classe;telephone;parent_nom;parent_prenom;parent_telephone;parent_lien", ...lignes].join("\r\n"), "utf-8");
  const envoyer = (route: "apercu" | "", contenu: Buffer, annee = anneeId, nomFichier = "liste.csv") =>
    request(app.getHttpServer())
      .post(`/inscriptions/import${route ? `/${route}` : ""}`)
      .set("Cookie", cookieScolarite)
      .field("anneeId", annee)
      .attach("fichier", contenu, nomFichier);
  const etudiantNomme = async (nom: string) => (await etudiants.find()).find((e) => e.nom === nom) ?? null;

  beforeAll(async () => {
    app = await creerAppDeTest();
    dataSource = app.get<DataSource>(getDataSourceToken());
    utilisateurs = dataSource.getRepository(UtilisateurEntity);
    etudiants = dataSource.getRepository(EtudiantEntity);

    const cookieDirection = await creerCompte("Direction");
    const departement = await request(app.getHttpServer()).post("/departements").set("Cookie", cookieDirection).send({ nom: "Import", code: `E2E-IMP-${SUFFIXE}` }).expect(201);
    idsDepartements.push(departement.body.id);
    classeNom = `L1 Import ${SUFFIXE}`;
    const classe = await request(app.getHttpServer()).post("/classes").set("Cookie", cookieDirection).send({ codeMatricule: "LC", nom: classeNom, filiere: "GL", niveau: "L1", departementId: departement.body.id }).expect(201);
    idsClasses.push(classe.body.id);
    const annee = await request(app.getHttpServer())
      .post("/annees")
      .set("Cookie", cookieDirection)
      .send({ libelle: `E2E-IMP-${SUFFIXE}`, dateDebut: formatDate(ajouterJours(AUJOURDHUI, -30)), dateFin: formatDate(ajouterJours(AUJOURDHUI, 300)) })
      .expect(201);
    anneeId = annee.body.id;
    const suivante = await request(app.getHttpServer())
      .post("/annees")
      .set("Cookie", cookieDirection)
      .send({ libelle: `E2E-IMP2-${SUFFIXE}`, dateDebut: formatDate(ajouterJours(AUJOURDHUI, 301)), dateFin: formatDate(ajouterJours(AUJOURDHUI, 600)) })
      .expect(201);
    anneeSuivanteId = suivante.body.id;
    idsAnnees.push(anneeId, anneeSuivanteId);

    cookieScolarite = await creerCompte("Gestionnaire de scolarité");
  });

  afterAll(async () => {
    const ids = (await etudiants.find()).filter((e) => e.nom.startsWith(`IMP${SUFFIXE}`)).map((e) => e.id);
    if (ids.length) {
      await dataSource.query('DELETE FROM "inscriptions" WHERE "etudiantId" = ANY($1)', [ids]);
      const parents = await dataSource.query('SELECT "parent_id" FROM "parents_etudiants" WHERE "etudiant_id" = ANY($1)', [ids]);
      await dataSource.query('DELETE FROM "parents_etudiants" WHERE "etudiant_id" = ANY($1)', [ids]);
      if (parents.length) await dataSource.query('DELETE FROM "parents" WHERE "id" = ANY($1)', [parents.map((p: { parent_id: string }) => p.parent_id)]);
      await dataSource.query('DELETE FROM "envois_sms" WHERE "etudiantId" = ANY($1)', [ids]);
      await dataSource.query('DELETE FROM "sessions" WHERE "utilisateurId" = ANY($1)', [ids]);
      await etudiants.delete(ids);
    }
    if (idsAnnees.length) await dataSource.query('DELETE FROM "annees_academiques" WHERE "id" = ANY($1)', [idsAnnees]);
    if (idsClasses.length) await dataSource.query('DELETE FROM "classes" WHERE "id" = ANY($1)', [idsClasses]);
    if (idsDepartements.length) await dataSource.query('DELETE FROM "departements" WHERE "id" = ANY($1)', [idsDepartements]);
    if (idsUtilisateurs.length) await utilisateurs.delete(idsUtilisateurs);
    await app.close();
  });

  it("refuse l'import à un autre rôle que la scolarité", async () => {
    const cookie = await creerCompte("Direction");
    await request(app.getHttpServer()).post("/inscriptions/import/apercu").set("Cookie", cookie).attach("fichier", csv(), "liste.csv").expect(403);
  });

  it("refuse un fichier qui n'est pas un CSV ou dont il manque des colonnes", async () => {
    await envoyer("apercu", csv(), anneeId, "liste.xlsx").expect(400);
    const r = await envoyer("apercu", Buffer.from("nom;prenom\nA;B")).expect(400);
    expect(r.body.erreur).toContain("date_naissance");
  });

  it("aperçu : un verdict par ligne, sans rien écrire", async () => {
    const r = await envoyer(
      "apercu",
      csv(
        `IMP${SUFFIXE}A;Grâce;12/03/2005;${classeNom};${tel(1)};MOUKALA;Jean;+24205${SUFFIXE}1;Père`,
        `IMP${SUFFIXE}B;Paul;01/01/2004;${classeNom.toUpperCase()};;;;;`,
        `IMP${SUFFIXE}C;Luc;01/01/2004;Classe inexistante;;;;;`,
        `IMP${SUFFIXE}D;Marc;01/01/2004;${classeNom};${tel(1)};;;;`,
        `imp${SUFFIXE}a;GRACE;2005-03-12;${classeNom};;;;;`,
        `IMP${SUFFIXE}E;Jo;31/02/2004;${classeNom};;;;;`,
      ),
    ).expect(200);

    expect(r.body.lignes.map((l: { verdict: string }) => l.verdict)).toEqual(["creation", "creation", "rejet", "rejet", "doublon", "rejet"]);
    expect(r.body.lignes[1].avertissements[0]).toContain("Sans téléphone");
    expect(r.body.lignes[2].motifs[0]).toContain("inconnue");
    expect(r.body.lignes[3].motifs[0]).toContain("ligne 2");
    expect(r.body.lignes[4].motifs[0]).toContain("ligne 2");
    expect(r.body.totaux).toMatchObject({ creation: 2, rejet: 3, doublon: 1, sansTelephone: 1 });
    expect(await etudiantNomme(`IMP${SUFFIXE}A`)).toBeNull();
  });

  it("import : crée les comptes valides, avec ou sans téléphone, et met le SMS de matricule en file", async () => {
    const r = await envoyer(
      "",
      csv(
        `IMP${SUFFIXE}A;Grâce;12/03/2005;${classeNom};${tel(1)};MOUKALA;Jean;+24205${SUFFIXE}1;Père`,
        `IMP${SUFFIXE}B;Paul;01/01/2004;${classeNom};;;;;`,
        `IMP${SUFFIXE}C;Luc;01/01/2004;Classe inexistante;;;;;`,
      ),
    ).expect(200);

    expect(r.body.totaux).toMatchObject({ creation: 2, rejet: 1 });
    const [a, b] = r.body.lignes;
    expect(a.matricule).toMatch(/^\d{2}[A-Z]{2}\d{2,}$/);
    expect(b.matricule).toMatch(/^\d{2}[A-Z]{2}\d{2,}$/);
    expect(a.matricule).not.toBe(b.matricule);

    const avec = await etudiantNomme(`IMP${SUFFIXE}A`);
    const sans = await etudiantNomme(`IMP${SUFFIXE}B`);
    expect(avec).toMatchObject({ contact: tel(1), statutCompte: "en_attente_activation" });
    expect(sans).toMatchObject({ contact: null, statutCompte: "en_attente_activation" });
    const sms = await dataSource.query('SELECT "objet" FROM "envois_sms" WHERE "etudiantId" = $1', [avec!.id]);
    expect(sms).toEqual([{ objet: "compte" }]);
    expect(await dataSource.query('SELECT 1 FROM "envois_sms" WHERE "etudiantId" = $1', [sans!.id])).toHaveLength(0);
    const dossier = await request(app.getHttpServer()).get(`/etudiants/${avec!.id}`).set("Cookie", cookieScolarite).expect(200);
    expect(dossier.body.parents).toHaveLength(1);
  });

  it("réimporter la même liste ne crée rien", async () => {
    const r = await envoyer("", csv(`IMP${SUFFIXE}A;Grâce;12/03/2005;${classeNom};${tel(1)};;;;`, `IMP${SUFFIXE}B;Paul;01/01/2004;${classeNom};;;;;`)).expect(200);
    expect(r.body.totaux).toMatchObject({ creation: 0, deja_inscrit: 2 });
    expect((await etudiants.find()).filter((e) => e.nom === `IMP${SUFFIXE}A`)).toHaveLength(1);
  });

  it("refuse un téléphone déjà porté par un autre compte", async () => {
    const r = await envoyer("apercu", csv(`IMP${SUFFIXE}F;Eve;01/01/2004;${classeNom};${tel(1)};;;;`)).expect(200);
    expect(r.body.lignes[0]).toMatchObject({ verdict: "rejet", motifs: ["Ce téléphone appartient déjà à un autre compte."] });
  });

  it("l'année suivante, un étudiant connu est réinscrit avec son matricule, et son numéro manquant complété", async () => {
    const sans = await etudiantNomme(`IMP${SUFFIXE}B`);
    const r = await envoyer("", csv(`IMP${SUFFIXE}B;Paul;01/01/2004;${classeNom};${tel(2)};;;;`), anneeSuivanteId).expect(200);
    expect(r.body.lignes[0]).toMatchObject({ verdict: "reinscription", matricule: sans!.matricule });
    expect((await etudiantNomme(`IMP${SUFFIXE}B`))!.contact).toBe(tel(2));
    const inscriptions = await dataSource.query('SELECT "anneeId" FROM "inscriptions" WHERE "etudiantId" = $1', [sans!.id]);
    expect(inscriptions.map((i: { anneeId: string }) => i.anneeId).sort()).toEqual([anneeId, anneeSuivanteId].sort());
  });

  it("la scolarité complète le numéro d'un étudiant inscrit sans téléphone, puis lui envoie son matricule", async () => {
    await envoyer("", csv(`IMP${SUFFIXE}G;Ana;02/02/2004;${classeNom};;;;;`)).expect(200);
    const g = await etudiantNomme(`IMP${SUFFIXE}G`);
    await request(app.getHttpServer()).patch(`/etudiants/${g!.id}/telephone`).set("Cookie", cookieScolarite).send({ contact: tel(1) }).expect(409);
    const r = await request(app.getHttpServer()).patch(`/etudiants/${g!.id}/telephone`).set("Cookie", cookieScolarite).send({ contact: tel(3) }).expect(200);
    expect(r.body.etudiant.contact).toBe(tel(3));
    expect(r.body.sms.statut).toBe("non_configure");
  });

  describe("CU24 : activation par matricule seul, immédiate", () => {
    let etudiant: EtudiantEntity;
    const activer = (identifiantAppareil: string, motDePasse = "Etudiant1") =>
      request(app.getHttpServer()).post("/auth/activation").send({ matricule: etudiant.matricule.toLowerCase(), motDePasse, identifiantAppareil, appareilDecrit: "Tecno Spark 10 · Android 14" });
    const connexion = () => request(app.getHttpServer()).post("/auth/connexion").send({ identifiant: etudiant.matricule, motDePasse: "Etudiant1", client: "mobile" });

    beforeAll(async () => {
      etudiant = (await etudiantNomme(`IMP${SUFFIXE}A`))!;
    });

    it("le matricule suffit : le compte s'ouvre aussitôt, sans validation, et l'étudiant est prévenu par SMS", async () => {
      const r = await activer("appareil-1").expect(200);
      expect(r.body.token).toEqual(expect.any(String));
      expect(r.body.profil.matricule).toBe(etudiant.matricule);
      expect(await etudiants.findOneByOrFail({ id: etudiant.id })).toMatchObject({ statutCompte: "actif", identifiantAppareil: "appareil-1", appareilDecrit: "Tecno Spark 10 · Android 14" });
      await connexion().expect(200);
      const sms = await dataSource.query('SELECT 1 FROM "envois_sms" WHERE "etudiantId" = $1 AND "objet" = $2', [etudiant.id, "compte"]);
      expect(sms.length).toBe(2); // matricule à l'import, puis confirmation d'activation
    });

    it("un compte ne s'active qu'une fois : un autre téléphone ne peut pas le reprendre", async () => {
      await activer("appareil-intrus").expect(400);
    });

    it("la scolarité voit le téléphone qui a activé le compte, et peut annuler une activation signalée", async () => {
      const liste = await request(app.getHttpServer()).get(`/comptes-etudiants?recherche=${etudiant.matricule}`).set("Cookie", cookieScolarite).expect(200);
      expect(liste.body[0]).toMatchObject({ statutCompte: "actif", appareilAssocie: true, appareilDecrit: "Tecno Spark 10 · Android 14", telephoneRenseigne: true });
      expect(liste.body[0].activeLe).toEqual(expect.any(String));
      await request(app.getHttpServer()).post(`/comptes-etudiants/${etudiant.id}/annulation-activation`).set("Cookie", cookieScolarite).expect(200);
      expect(await etudiants.findOneByOrFail({ id: etudiant.id })).toMatchObject({ statutCompte: "en_attente_activation", motDePasseHash: null, identifiantAppareil: null, appareilDecrit: null, activeLe: null });
      await connexion().expect(403);
      await request(app.getHttpServer()).post(`/comptes-etudiants/${etudiant.id}/annulation-activation`).set("Cookie", cookieScolarite).expect(409);
    });

    it("après annulation, le vrai étudiant réactive depuis son téléphone", async () => {
      await activer("appareil-2").expect(200);
      expect((await etudiants.findOneByOrFail({ id: etudiant.id })).identifiantAppareil).toBe("appareil-2");
    });

    it("un étudiant inscrit sans téléphone s'active aussi, sans SMS", async () => {

      await envoyer("", csv(`IMP${SUFFIXE}H;Noé;03/03/2004;${classeNom};;;;;`)).expect(200);
      const h = (await etudiantNomme(`IMP${SUFFIXE}H`))!;
      await request(app.getHttpServer()).post("/auth/activation").send({ matricule: h.matricule, motDePasse: "Etudiant1", identifiantAppareil: "appareil-h" }).expect(200);
      expect(await dataSource.query('SELECT 1 FROM "envois_sms" WHERE "etudiantId" = $1', [h.id])).toHaveLength(0);
    });

    it("un matricule inconnu est refusé", async () => {
      await request(app.getHttpServer()).post("/auth/activation").send({ matricule: "CIRAS-0000-0000", motDePasse: "Etudiant1", identifiantAppareil: "x" }).expect(400);
    });
  });
});
