import { INestApplication } from "@nestjs/common";
import { getDataSourceToken } from "@nestjs/typeorm";
import request from "supertest";
import type { DataSource, Repository } from "typeorm";
import { connexionScolarite } from "./utils/scolarite.js";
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
 * (import de la liste de la secrétaire) et (activation par matricule seul, immédiate).
 * Toutes les requêtes d'import passent `anneeId` : d'autres fichiers e2e créent aussi des années « en cours ».
 */
describe("Import des inscriptions et activation validée (e2e)", () => {
  let app: INestApplication;
  // Classes et salles : créées par la division de la scolarité et des examens (RG14).
  let cookieSco: string | undefined;
  const sco = async () => (cookieSco ??= await connexionScolarite(app));
  let dataSource: DataSource;
  let utilisateurs: Repository<UtilisateurEntity>;
  let etudiants: Repository<EtudiantEntity>;
  const idsUtilisateurs: string[] = [];
  const structure: { cycleId?: string; filiereId?: string; parcoursId?: string; salleId?: string } = {};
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

  // Le matricule est obligatoire à l'import : chaque étudiant de test a le sien, tiré de la lettre qui termine son
  // nom (« IMP…A » → n° 01), donc stable d'un import à l'autre (réimport, réinscription).
  const matriculeDe = (nom: string) => `LIC-M${SUFFIXE}-AB-${String(nom.slice(-1).toUpperCase().charCodeAt(0) - 64).padStart(2, "0")}-26`;
  const csv = (...lignes: string[]) =>
    Buffer.from(
      ["nom;prenom;date_naissance;classe;telephone;parent_nom;parent_prenom;parent_telephone;parent_lien;matricule", ...lignes.map((l) => `${l};${matriculeDe(l.split(";")[0])}`)].join("\r\n"),
      "utf-8",
    );
  const envoyer = (route: "apercu" | "", contenu: Buffer, annee = anneeId, nomFichier = "liste.csv", classeId?: string) => {
    const requete = request(app.getHttpServer())
      .post(`/inscriptions/import${route ? `/${route}` : ""}`)
      .set("Cookie", cookieScolarite)
      .field("anneeId", annee);
    if (classeId) requete.field("classeId", classeId);
    return requete.attach("fichier", contenu, nomFichier);
  };
  const etudiantNomme = async (nom: string) => (await etudiants.find()).find((e) => e.nom === nom) ?? null;

  beforeAll(async () => {
    app = await creerAppDeTest();
    dataSource = app.get<DataSource>(getDataSourceToken());
    utilisateurs = dataSource.getRepository(UtilisateurEntity);
    etudiants = dataSource.getRepository(EtudiantEntity);

    const cookieDirection = await creerCompte("Direction");
    // Structure LMD : cycle, filière, parcours qui couvre la Licence 1 ; la classe se rattache au parcours et au niveau.
    structure.cycleId = (await request(app.getHttpServer()).post("/cycles").set("Cookie", cookieDirection).send({ nom: `E2E-IMP cycle ${SUFFIXE}`, code: `E2E-IMP-C-${SUFFIXE}`, nbAnnees: 3 }).expect(201)).body.id;
    structure.filiereId = (await request(app.getHttpServer()).post("/filieres").set("Cookie", cookieDirection)
      .send({ nom: `E2E-IMP filière ${SUFFIXE}`, code: `E2E-IMP-${SUFFIXE}` }).expect(201)).body.id;
    structure.parcoursId = (await request(app.getHttpServer()).post("/parcours").set("Cookie", cookieDirection)
      .send({ nom: "Tronc commun", code: `E2E-IMP-P-${SUFFIXE}`, troncCommun: true, filiereId: structure.filiereId, cycleId: structure.cycleId }).expect(201)).body.id;
    classeNom = `L1 Import ${SUFFIXE}`;
    structure.salleId = (await request(app.getHttpServer()).post("/salles").set("Cookie", await sco()).send({ nom: `E2E-IMP salle ${SUFFIXE}`, capacite: 30 }).expect(201)).body.id;
    const classe = await request(app.getHttpServer()).post("/classes").set("Cookie", await sco()).send({ codeMatricule: "LC", nom: classeNom, filiereId: structure.filiereId, cycleId: structure.cycleId, parcoursId: structure.parcoursId, niveauId: "niv_L1" }).expect(201);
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
    // La classe de la liste est ouverte pour les deux années : l'inscription porte la classe de l'année.
    for (const a of [anneeId, anneeSuivanteId]) {
      await request(app.getHttpServer()).post("/classes-annees").set("Cookie", await sco()).send({ classeId: classe.body.id, anneeId: a, salleId: structure.salleId }).expect(201);
    }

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
    if (idsClasses.length) await dataSource.query('DELETE FROM "classes_annees" WHERE "classeId" = ANY($1)', [idsClasses]);
    if (idsAnnees.length) await dataSource.query('DELETE FROM "annees_academiques" WHERE "id" = ANY($1)', [idsAnnees]);
    if (idsClasses.length) await dataSource.query('DELETE FROM "classes" WHERE "id" = ANY($1)', [idsClasses]);
    if (structure.salleId) await dataSource.query('DELETE FROM "salles" WHERE "id" = $1', [structure.salleId]);
    if (structure.parcoursId) await dataSource.query('DELETE FROM "semestres" WHERE "parcoursId" = $1', [structure.parcoursId]);
    if (structure.parcoursId) await dataSource.query('DELETE FROM "parcours" WHERE "id" = $1', [structure.parcoursId]);
    if (structure.filiereId) await dataSource.query('DELETE FROM "filieres" WHERE "id" = $1', [structure.filiereId]);
    if (structure.cycleId) await dataSource.query('DELETE FROM "cycles" WHERE "id" = $1', [structure.cycleId]);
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
    expect(r.body.erreur).toContain("matricule");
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
    expect(a.matricule).toBe(matriculeDe("A"));
    expect(b.matricule).toBe(matriculeDe("B"));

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
    const inscriptions = await dataSource.query('SELECT ca."anneeId" FROM "inscriptions" i JOIN "classes_annees" ca ON ca."id" = i."classeAnneeId" WHERE i."etudiantId" = $1', [sans!.id]);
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

  describe("Activation par matricule et date de naissance, immédiate", () => {
    let etudiant: EtudiantEntity;
    // Au plus 10 activations par minute (Throttle de la route) : ce fichier en fait 10, pas une de plus.
    const activer = (identifiantAppareil: string, motDePasse = "Etudiant1", dateNaissance: string | null = "2005-03-12") =>
      request(app.getHttpServer())
        .post("/auth/activation")
        .send({ matricule: etudiant.matricule.toLowerCase(), motDePasse, identifiantAppareil, appareilDecrit: "Tecno Spark 10 · Android 14", ...(dateNaissance ? { dateNaissance } : {}) });
    const connexion = () => request(app.getHttpServer()).post("/auth/connexion").send({ identifiant: etudiant.matricule, motDePasse: "Etudiant1", client: "mobile" });

    beforeAll(async () => {
      etudiant = (await etudiantNomme(`IMP${SUFFIXE}A`))!;
    });

    it("le matricule seul ne suffit pas, ni une fausse date de naissance", async () => {
      const seul = await activer("appareil-1", "Etudiant1", null).expect(400);
      expect(seul.body.erreur).toContain("date de naissance ou code incorrect");
      await activer("appareil-1", "Etudiant1", "2005-12-03").expect(400);
      expect((await etudiants.findOneByOrFail({ id: etudiant.id })).statutCompte).toBe("en_attente_activation");
    });

    it("matricule et date de naissance : le compte s'ouvre aussitôt, sans validation, et l'étudiant est prévenu par SMS", async () => {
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
      await request(app.getHttpServer()).post("/auth/activation").send({ matricule: h.matricule, motDePasse: "Etudiant1", identifiantAppareil: "appareil-h", dateNaissance: "2004-03-03" }).expect(200);
      expect(await dataSource.query('SELECT 1 FROM "envois_sms" WHERE "etudiantId" = $1', [h.id])).toHaveLength(0);
    });

    it("un matricule inconnu est refusé", async () => {
      await request(app.getHttpServer()).post("/auth/activation").send({ matricule: "CIRAS-0000-0000", motDePasse: "Etudiant1", identifiantAppareil: "x", dateNaissance: "2004-03-03" }).expect(400);
    });
  });

  describe("matricules au format des listes 2026-2027 (LIC-INFO1A-AP-01-26)", () => {
    // Code de classe propre à ce run (la base de test est partagée) : « T » + 6 chiffres.
    const code = `T${SUFFIXE}`;
    const matI = `LIC-${code}-II-01-26`;
    const matJ = `LIC-${code}-JJ-02-26`;
    const csvMatricule = (...lignes: string[]) =>
      Buffer.from(["nom;prenom;date_naissance;classe;telephone;parent_nom;parent_prenom;parent_telephone;parent_lien;matricule", ...lignes].join("\r\n"), "utf-8");

    it("import : la liste fournit le matricule, repris tel quel (casse, espaces et tirets normalisés)", async () => {
      const r = await envoyer("", csvMatricule(`IMP${SUFFIXE}I;Ines;04/04/2004;${classeNom};;;;;;lic ${code.toLowerCase()} ii 01 26`)).expect(200);
      expect(r.body.lignes[0]).toMatchObject({ verdict: "creation", matricule: matI, motifs: [] });
      expect(r.body.lignes[0].avertissements.join(" ")).not.toContain("code");
      expect(await etudiantNomme(`IMP${SUFFIXE}I`)).toMatchObject({ matricule: matI, identifiant: matI, statutCompte: "en_attente_activation" });
    });

    it("import : un matricule déjà porté par un autre compte rejette la ligne", async () => {
      const r = await envoyer("apercu", csvMatricule(`IMP${SUFFIXE}K;Kim;05/05/2004;${classeNom};;;;;;${matI}`)).expect(200);
      expect(r.body.lignes[0].verdict).toBe("rejet");
      expect(r.body.lignes[0].motifs[0]).toContain("déjà attribué");
    });

    it("import : un matricule illisible rejette la ligne en montrant le format attendu", async () => {
      const r = await envoyer("apercu", csvMatricule(`IMP${SUFFIXE}L;Léa;06/06/2004;${classeNom};;;;;;LIC-${code}-L-03`)).expect(200);
      expect(r.body.lignes[0].verdict).toBe("rejet");
      expect(r.body.lignes[0].motifs[0]).toContain("LIC-INFO1A-AP-01-26");
    });

    it("activation et connexion : le matricule tapé en minuscules avec des espaces est reconnu", async () => {
      const tape = `lic ${code.toLowerCase()} ii 01 26`;
      await request(app.getHttpServer()).post("/auth/activation").send({ matricule: tape, motDePasse: "Etudiant1", identifiantAppareil: "appareil-i", dateNaissance: "2004-04-04" }).expect(200);
      await request(app.getHttpServer()).post("/auth/connexion").send({ identifiant: tape, motDePasse: "Etudiant1", client: "mobile" }).expect(200);
      await request(app.getHttpServer()).post("/auth/connexion").send({ identifiant: matI, motDePasse: "Etudiant1", client: "mobile" }).expect(200);
    });

    it("saisie manuelle : la scolarité reporte le matricule de la liste", async () => {
      const r = await request(app.getHttpServer())
        .post("/etudiants")
        .set("Cookie", cookieScolarite)
        .send({ nom: `IMP${SUFFIXE}J`, prenom: "Jade", dateNaissance: "2004-07-07", classeId: idsClasses[0], dateInscription: formatDate(AUJOURDHUI), matricule: ` ${matJ.toLowerCase()} ` })
        .expect(201);
      expect(r.body.etudiant.matricule).toBe(matJ);
    });

    it("saisie manuelle : refuse un matricule illisible ou déjà attribué", async () => {
      const base = { prenom: "Zoé", dateNaissance: "2004-08-08", classeId: idsClasses[0], dateInscription: formatDate(AUJOURDHUI) };
      const illisible = await request(app.getHttpServer()).post("/etudiants").set("Cookie", cookieScolarite).send({ ...base, nom: `IMP${SUFFIXE}M`, matricule: "LIC-XX" }).expect(400);
      expect(illisible.body.erreur).toContain("LIC-INFO1A-AP-01-26");
      const pris = await request(app.getHttpServer()).post("/etudiants").set("Cookie", cookieScolarite).send({ ...base, nom: `IMP${SUFFIXE}N`, matricule: matJ }).expect(409);
      expect(pris.body.erreur).toContain("déjà attribué");
      expect(await etudiantNomme(`IMP${SUFFIXE}M`)).toBeNull();
      expect(await etudiantNomme(`IMP${SUFFIXE}N`)).toBeNull();
    });

    it("saisie manuelle : sans matricule, refusée - l'application n'en attribue jamais", async () => {
      const base = { nom: `IMP${SUFFIXE}O`, prenom: "Olga", dateNaissance: "2004-09-09", classeId: idsClasses[0], dateInscription: formatDate(AUJOURDHUI) };
      const absent = await request(app.getHttpServer()).post("/etudiants").set("Cookie", cookieScolarite).send(base).expect(400);
      expect(JSON.stringify(absent.body)).toContain("matricule");
      await request(app.getHttpServer()).post("/etudiants").set("Cookie", cookieScolarite).send({ ...base, matricule: "   " }).expect(400);
      expect(await etudiantNomme(`IMP${SUFFIXE}O`)).toBeNull();
    });
  });

  describe("listes de la Scolarité telles quelles : sans date de naissance ni colonne classe", () => {
    const code = `S${SUFFIXE}`;
    const matP = `LIC-${code}-PP-01-26`;
    const matQ = `LIC-${code}-QQ-02-26`;
    const liste = (...lignes: string[]) =>
      Buffer.from([`LISTE DES ÉTUDIANTS - ${classeNom};;;;;;`, "N°;MATRICULE;NOM (S);PRÉNOM (S);GENRE;STATUT;CATÉGORIE", ...lignes].join("\r\n"), "utf-8");

    it("sans classe choisie, chaque ligne est rejetée avec la marche à suivre", async () => {
      const r = await envoyer("apercu", liste(`01;${matP};IMP${SUFFIXE}P;Pia;F;Nouveau;Payant`)).expect(200);
      expect(r.body.lignes[0].verdict).toBe("rejet");
      expect(r.body.lignes[0].motifs[0]).toContain("choisissez la classe");
    });

    it("avec la classe choisie à l'import : comptes créés, date de naissance à compléter ; ligne sans matricule refusée", async () => {
      const r = await envoyer(
        "",
        liste(`01;${matP};IMP${SUFFIXE}P;Pia;F;Nouveau;Payant`, `02;${matQ.toLowerCase()};IMP${SUFFIXE}Q;Quentin;M;Nouveau;Boursier`, `03;;IMP${SUFFIXE}R;Rita;F;Nouveau;Payant`),
        anneeId,
        "liste.csv",
        idsClasses[0],
      ).expect(200);
      expect(r.body.lignes.map((l: { verdict: string }) => l.verdict)).toEqual(["creation", "creation", "rejet"]);
      expect(r.body.lignes[0]).toMatchObject({ classe: classeNom, matricule: matP });
      expect(r.body.lignes[0].avertissements).toContain("Sans date de naissance : à compléter dans le dossier.");
      expect(r.body.lignes[2].motifs[0]).toContain("Matricule vide");
      expect(await etudiantNomme(`IMP${SUFFIXE}P`)).toMatchObject({ matricule: matP, dateNaissance: null, statutCompte: "en_attente_activation" });
      expect(await etudiantNomme(`IMP${SUFFIXE}R`)).toBeNull();
      const dossier = await request(app.getHttpServer()).get(`/etudiants/${(await etudiantNomme(`IMP${SUFFIXE}P`))!.id}`).set("Cookie", cookieScolarite).expect(200);
      expect(dossier.body.dateNaissance).toBeNull();
    });

    it("réimporter la liste reconnaît les étudiants par leur matricule (sans date de naissance)", async () => {
      const r = await envoyer("apercu", liste(`01;${matP};IMP${SUFFIXE}P;Pia;F;Nouveau;Payant`), anneeId, "liste.csv", idsClasses[0]).expect(200);
      expect(r.body.lignes[0]).toMatchObject({ verdict: "deja_inscrit", matricule: matP });
    });

    it("deux noms différents pour un même matricule dans la liste : la seconde ligne est rejetée", async () => {
      const r = await envoyer(
        "apercu",
        liste(`01;LIC-${code}-ZZ-09-26;IMP${SUFFIXE}Y;Yan;M;;`, `02;LIC-${code}-ZZ-09-26;IMP${SUFFIXE}Z;Zoe;F;;`),
        anneeId,
        "liste.csv",
        idsClasses[0],
      ).expect(200);
      expect(r.body.lignes.map((l: { verdict: string }) => l.verdict)).toEqual(["creation", "rejet"]);
      expect(r.body.lignes[1].motifs[0]).toContain("ligne 3");
    });

    it("l'étudiant importé sans date de naissance active son compte avec le code remis par la scolarité, puis se connecte", async () => {
      const q = (await etudiantNomme(`IMP${SUFFIXE}Q`))!;
      const activerQ = (preuve: Record<string, string>) =>
        request(app.getHttpServer()).post("/auth/activation").send({ matricule: matQ, motDePasse: "Etudiant1", identifiantAppareil: "appareil-q", ...preuve });
      await request(app.getHttpServer()).post(`/comptes-etudiants/${q.id}/code-activation`).set("Cookie", cookieScolarite).expect(200);
      const second = await request(app.getHttpServer()).post(`/comptes-etudiants/${q.id}/code-activation`).set("Cookie", cookieScolarite).expect(200);
      expect(second.body.code).toMatch(/^\d{6}$/);
      // Sans date de naissance au dossier, une date ne prouve rien : seul le code (le plus récent) ouvre le compte.
      await activerQ({ dateNaissance: "2004-01-01" }).expect(400);
      await activerQ({ code: second.body.code }).expect(200);
      await request(app.getHttpServer()).post(`/comptes-etudiants/${q.id}/code-activation`).set("Cookie", cookieScolarite).expect(409);
      const journal = await dataSource.query(`SELECT 1 FROM "journal_actions" WHERE "action" = 'code_activation_remis' AND "cible" LIKE $1`, [`%${matQ}%`]);
      expect(journal.length).toBe(2);
      await request(app.getHttpServer()).post("/auth/connexion").send({ identifiant: matQ.toLowerCase(), motDePasse: "Etudiant1", client: "mobile" }).expect(200);
    });
  });
});
