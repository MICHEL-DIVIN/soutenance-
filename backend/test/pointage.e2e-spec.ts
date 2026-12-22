import { INestApplication } from "@nestjs/common";
import { getDataSourceToken } from "@nestjs/typeorm";
import request from "supertest";
import type { DataSource, Repository } from "typeorm";
import { connexionScolarite } from "./utils/scolarite.js";
import { creerAppDeTest } from "./utils/creer-app.js";
import { PersonnelAdministratifEntity } from "../src/identity/entities/personnel-administratif.entity.js";
import { EnseignantEntity } from "../src/identity/entities/enseignant.entity.js";
import { EtudiantEntity } from "../src/identity/entities/etudiant.entity.js";
import { UtilisateurEntity } from "../src/identity/entities/utilisateur.entity.js";
import { DepartementEntity } from "../src/planification/entities/departement.entity.js";
import { hacherMotDePasse } from "../src/auth/securite.js";
import { genererId } from "../src/common/util/id-generator.js";
import { SeanceEntity } from "../src/planification/entities/seance.entity.js";
import { combinerDateHeure, construireQRSigne, trancheTemporelle } from "../src/pointage/regles.js";
import { calculerHmacQR, genererSecretSeance } from "../src/pointage/qr-code.js";
import { numeroTest } from "./utils/numeros.js";

const JOURS_FR = ["dimanche", "lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi"] as const;
function formatDate(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
function formatHeure(d: Date): string {
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

// `ConfigModule.forRoot({ validate })` lit l'environnement à l'évaluation du module `AppModule` - donc dès
// l'import de `creerAppDeTest` en tête de ce fichier, avant tout code de `beforeAll`. Un `process.env.X = ...`
// mis ici n'aurait donc AUCUN effet sur `ConfigService` (vérifié : `resoudreCampus` verrait toujours l'ancienne
// valeur). CIRAS_CAMPUS_LAT/LNG/RAYON doivent donc déjà valoir ce qui suit AVANT le lancement de Node - dans
// l'environnement du job CI (voir backend-ci.yml) ou exporté dans le shell pour un run local. Aucun autre
// fichier e2e n'appelle /pointage/scan ou /pointage/scan/differe : cette géofence n'affecte qu'eux.
const CAMPUS = { lat: 4.26, lng: 15.28, rayon: 300 };
// Un point à ~1,1km au nord du campus (largement hors du rayon de test 300m) - sert au cas de rejet géofence.
const LOIN_DU_CAMPUS = { lat: 4.27, lng: 15.28 };

// Le semestre de ce fichier ne dure qu'aujourd'hui et le créneau doit démarrer "maintenant" (séance en cours,
// horodatages réels) : aucun jour de repli possible si aujourd'hui est un dimanche, puisque `JOURS` (backend)
// n'autorise pas de cours ce jour-là - plutôt que fausser le scénario, ce fichier est sauté ce jour précis.
describe.skipIf(new Date().getDay() === 0)("Pointage (e2e)", () => {
  let app: INestApplication;

  // Classes et salles : créées par la division de la scolarité et des examens (RG14).
  let cookieSco: string | undefined;
  const sco = async () => (cookieSco ??= await connexionScolarite(app));
  let dataSource: DataSource;
  let utilisateurs: Repository<UtilisateurEntity>;
  let departements: Repository<DepartementEntity>;

  const idsUtilisateurs: string[] = [];
  let cookieDirection: string;
  let cookieScolarite: string;
  let cookieEnseignant: string;
  let departementId: string;
  let classeId: string;
  let anneeId: string;
  let seanceId: string;
  let emploiDuTempsId: string;
  let etudiant1: { id: string; identifiant: string };
  let etudiant2: { id: string; identifiant: string };
  let etudiant3: { id: string; identifiant: string };

  async function connexion(identifiant: string): Promise<string> {
    const r = await request(app.getHttpServer()).post("/auth/connexion").send({ identifiant, motDePasse: "Azerty12" }).expect(200);
    const cookie = r.headers["set-cookie"];
    return (Array.isArray(cookie) ? cookie[0] : cookie) as string;
  }

  async function creerPersonnel(fonction: "Direction" | "Gestionnaire de scolarité") {
    const p = utilisateurs.manager.create(PersonnelAdministratifEntity, {
      id: genererId("usr"),
      identifiant: `e2e_pt_${fonction === "Direction" ? "dir" : "scol"}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      nom: "Test",
      prenom: fonction,
      contact: numeroTest(),
      fonction,
      statutCompte: "actif",
      motDePasseHash: await hacherMotDePasse("Azerty12"),
    });
    await utilisateurs.manager.save(p);
    idsUtilisateurs.push(p.id);
    return p.identifiant;
  }

  async function creerEnseignant() {
    const identifiant = `e2e_pt_ens_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const e = utilisateurs.manager.create(EnseignantEntity, {
      id: genererId("usr"),
      identifiant,
      nom: "Enseignant",
      prenom: "Test",
      contact: numeroTest(),
      matricule: identifiant,
      specialite: "Info",
      statutCompte: "actif",
      motDePasseHash: await hacherMotDePasse("Azerty12"),
    });
    await utilisateurs.manager.save(e);
    idsUtilisateurs.push(e.id);
    return { id: e.id, identifiant };
  }

  async function creerEtudiant(suffixe: string) {
    const identifiant = `e2e_pt_etu_${suffixe}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const e = utilisateurs.manager.create(EtudiantEntity, {
      id: genererId("usr"),
      identifiant,
      nom: `Etudiant${suffixe}`,
      prenom: "Test",
      contact: numeroTest(),
      matricule: identifiant,
      dateNaissance: "2003-01-01",
      statutCompte: "actif",
      motDePasseHash: await hacherMotDePasse("Azerty12"),
    });
    await utilisateurs.manager.save(e);
    idsUtilisateurs.push(e.id);
    return { id: e.id, identifiant };
  }

  async function inscrire(etudiant: { id: string }) {
    await request(app.getHttpServer())
      .post("/inscriptions")
      .set("Cookie", cookieScolarite)
      .send({ etudiantId: etudiant.id, classeId, anneeId, dateInscription: "2020-01-01" })
      .expect(201);
  }

  beforeAll(async () => {
    app = await creerAppDeTest();
    dataSource = app.get<DataSource>(getDataSourceToken());
    utilisateurs = dataSource.getRepository(UtilisateurEntity);
    departements = dataSource.getRepository(DepartementEntity);

    cookieDirection = await connexion(await creerPersonnel("Direction"));
    cookieScolarite = await connexion(await creerPersonnel("Gestionnaire de scolarité"));
    const enseignant = await creerEnseignant();
    cookieEnseignant = await connexion(enseignant.identifiant);

    const dep = await request(app.getHttpServer()).post("/departements").set("Cookie", cookieDirection).send({ nom: "Info", code: `E2EPT-${Date.now()}` }).expect(201);
    departementId = dep.body.id;

    const classe = await request(app.getHttpServer()).post("/classes").set("Cookie", await sco()).send({ codeMatricule: "LC", nom: "L3 GL", filiere: "GL", niveau: "L3", departementId }).expect(201);
    classeId = classe.body.id;
    const ue = await request(app.getHttpServer()).post("/ues").set("Cookie", cookieDirection).send({ nom: "Réseaux", code: `RESPT-${Date.now()}`, volumeHoraire: 40, semestreLmd: 5, departementId }).expect(201);
    const salle = await request(app.getHttpServer()).post("/salles").set("Cookie", await sco()).send({ nom: "A101PT", capacite: 30, batiment: "A" }).expect(201);
    const annee = await request(app.getHttpServer()).post("/annees").set("Cookie", cookieDirection).send({ libelle: "Test", dateDebut: "2020-01-01", dateFin: "2030-12-31" }).expect(201);
    anneeId = annee.body.id;

    const maintenant = new Date();
    const debut = new Date(maintenant.getTime() - 5 * 60_000);
    const fin = new Date(maintenant.getTime() + 55 * 60_000);
    const aujourdhui = formatDate(maintenant);

    const semestre = await request(app.getHttpServer())
      .post("/semestres")
      .set("Cookie", cookieDirection)
      .send({ anneeId: annee.body.id, libelle: "S-test", cycle: "licence", ordre: 1, dateDebut: aujourdhui, dateFin: aujourdhui })
      .expect(201);

    const creneau = await request(app.getHttpServer())
      .post("/creneaux")
      .set("Cookie", cookieDirection)
      .send({
        jour: JOURS_FR[maintenant.getDay()],
        heureDebut: formatHeure(debut),
        heureFin: formatHeure(fin),
        ueId: ue.body.id,
        enseignantId: enseignant.id,
        classeId: classe.body.id,
        salleId: salle.body.id,
        semestreId: semestre.body.id,
      })
      .expect(201);
    emploiDuTempsId = creneau.body.id;

    const publication = await request(app.getHttpServer()).post(`/semestres/${semestre.body.id}/publication`).set("Cookie", cookieDirection).expect(200);
    expect(publication.body.seancesCreees).toBe(1);
    const seances = await request(app.getHttpServer()).get(`/seances?semestreId=${semestre.body.id}`).set("Cookie", cookieDirection).expect(200);
    seanceId = seances.body[0].id;

    etudiant1 = await creerEtudiant("1");
    etudiant2 = await creerEtudiant("2");
    etudiant3 = await creerEtudiant("3");
    for (const e of [etudiant1, etudiant2, etudiant3]) {
      await request(app.getHttpServer())
        .post("/inscriptions")
        .set("Cookie", cookieScolarite)
        .send({ etudiantId: e.id, classeId: classe.body.id, anneeId: annee.body.id, dateInscription: "2020-01-01" })
        .expect(201);
    }
  });

  afterAll(async () => {
    await dataSource.query('DELETE FROM "presences"');
    await dataSource.query('DELETE FROM "inscriptions"');
    await dataSource.query('DELETE FROM "seances"');
    await dataSource.query('DELETE FROM "emplois_du_temps"');
    await dataSource.query('DELETE FROM "ues"');
    await dataSource.query('DELETE FROM "classes"');
    await dataSource.query('DELETE FROM "semestres"');
    await dataSource.query('DELETE FROM "annees_academiques"');
    await dataSource.query('DELETE FROM "salles"');
    if (departementId) await departements.delete({ id: departementId });
    if (idsUtilisateurs.length > 0) await utilisateurs.delete(idsUtilisateurs);
    await app.close();
  });

  it("l'enseignant démarre la séance et obtient un QR", async () => {
    const demarrage = await request(app.getHttpServer()).post(`/seances/${seanceId}/demarrage`).set("Cookie", cookieEnseignant).expect(200);
    expect(demarrage.body.statut).toBe("en_cours");
    // Distribué au démarrage (CU9 hors ligne) : c'est le seul point de distribution du secret qui permettra
    // au mobile enseignant de continuer à générer le QR localement s'il perd le réseau.
    expect(typeof demarrage.body.secretSeance).toBe("string");
    expect(demarrage.body.secretSeance.length).toBeGreaterThan(20);

    const qr = await request(app.getHttpServer()).get(`/seances/${seanceId}/qr`).set("Cookie", cookieEnseignant).expect(200);
    expect(qr.body.contenu).toMatch(/^CIRAS\|/);
    expect(qr.body.secretSeance).toBe(demarrage.body.secretSeance);
    expect(qr.body.nbInscrits).toBe(3);
    expect(qr.body.nbPresents).toBe(0);
  });

  it("refuse un QR invalide, puis un scan hors du périmètre du campus", async () => {
    const cookieEtu1 = await connexion(etudiant1.identifiant);

    const invalide = await request(app.getHttpServer())
      .post("/pointage/scan")
      .set("Cookie", cookieEtu1)
      .send({ contenu: "AUTRE|x|y", lat: CAMPUS.lat, lng: CAMPUS.lng, identifiantAppareil: "appareil-1" })
      .expect(400);
    expect(invalide.body.code).toBe("QR_INVALIDE");

    const qr = await request(app.getHttpServer()).get(`/seances/${seanceId}/qr`).set("Cookie", cookieEnseignant).expect(200);

    const horsPerimetre = await request(app.getHttpServer())
      .post("/pointage/scan")
      .set("Cookie", cookieEtu1)
      .send({ contenu: qr.body.contenu, lat: LOIN_DU_CAMPUS.lat, lng: LOIN_DU_CAMPUS.lng, identifiantAppareil: "appareil-1" })
      .expect(403);
    expect(horsPerimetre.body.code).toBe("HORS_PERIMETRE");
  });

  it("scanne avec succès dans le périmètre, lie l'appareil, puis refuse un appareil différent", async () => {
    const cookieEtu1 = await connexion(etudiant1.identifiant);
    const qr = await request(app.getHttpServer()).get(`/seances/${seanceId}/qr`).set("Cookie", cookieEnseignant).expect(200);

    const scan = await request(app.getHttpServer())
      .post("/pointage/scan")
      .set("Cookie", cookieEtu1)
      .send({ contenu: qr.body.contenu, lat: CAMPUS.lat, lng: CAMPUS.lng, identifiantAppareil: "appareil-1" })
      .expect(200);
    expect(scan.body.deja).toBe(false);
    expect(scan.body.seance.id).toBe(seanceId);
    expect(scan.body.heureValidation).toMatch(/^\d{2}:\d{2}$/);

    const qr2 = await request(app.getHttpServer()).get(`/seances/${seanceId}/qr`).set("Cookie", cookieEnseignant).expect(200);
    const autreAppareil = await request(app.getHttpServer())
      .post("/pointage/scan")
      .set("Cookie", cookieEtu1)
      .send({ contenu: qr2.body.contenu, lat: CAMPUS.lat, lng: CAMPUS.lng, identifiantAppareil: "appareil-DIFFERENT" })
      .expect(403);
    expect(autreAppareil.body.code).toBe("APPAREIL_NON_RECONNU");
  });

  it("empêche un même appareil d'être pinné à deux comptes étudiants différents (scan en ligne)", async () => {
    const cookieEtu2 = await connexion(etudiant2.identifiant);
    const cookieEtu3 = await connexion(etudiant3.identifiant);
    const appareilPartage = "appareil-partage-fraude";

    const qrA = await request(app.getHttpServer()).get(`/seances/${seanceId}/qr`).set("Cookie", cookieEnseignant).expect(200);
    const premier = await request(app.getHttpServer())
      .post("/pointage/scan")
      .set("Cookie", cookieEtu2)
      .send({ contenu: qrA.body.contenu, lat: CAMPUS.lat, lng: CAMPUS.lng, identifiantAppareil: appareilPartage })
      .expect(200);
    expect(premier.body.deja).toBe(false);

    // Étudiant 3 reste volontairement non pointé ici : le test CU12, CU13 plus bas vérifie qu'il devient "absent"
    // à la clôture, ce qui confirme que ce scan a bien été refusé sans laisser de trace de présence.
    const qrB = await request(app.getHttpServer()).get(`/seances/${seanceId}/qr`).set("Cookie", cookieEnseignant).expect(200);
    const second = await request(app.getHttpServer())
      .post("/pointage/scan")
      .set("Cookie", cookieEtu3)
      .send({ contenu: qrB.body.contenu, lat: CAMPUS.lat, lng: CAMPUS.lng, identifiantAppareil: appareilPartage })
      .expect(409);
    expect(second.body.code).toBe("APPAREIL_DEJA_UTILISE");
  });

  it("refuse en ligne un QR photographié il y a plusieurs minutes, même dans la fenêtre de la séance", async () => {
    // Démarrage reculé de 10 min pour qu'un QR d'il y a 5 min soit bien signé et dans la fenêtre officielle :
    // seule son ancienneté peut alors le faire refuser. Étudiant 3 reste non pointé (refus avant tout pin).
    const seances = dataSource.getRepository(SeanceEntity);
    const seance = await seances.findOneByOrFail({ id: seanceId });
    const demarrageReel = seance.horodatageDemarrage as Date;
    await seances.update(seanceId, { horodatageDemarrage: new Date(Date.now() - 10 * 60_000) });
    try {
      const tranche = trancheTemporelle(new Date(Date.now() - 5 * 60_000));
      const ancien = construireQRSigne(seanceId, tranche, calculerHmacQR(seance.secretSeance as string, seanceId, tranche));
      const cookieEtu3 = await connexion(etudiant3.identifiant);
      const refus = await request(app.getHttpServer())
        .post("/pointage/scan")
        .set("Cookie", cookieEtu3)
        .send({ contenu: ancien, lat: CAMPUS.lat, lng: CAMPUS.lng, identifiantAppareil: "appareil-photo-relayee" })
        .expect(400);
      expect(refus.body.code).toBe("QR_EXPIRE");
    } finally {
      await seances.update(seanceId, { horodatageDemarrage: demarrageReel });
    }
  });

  it("CU11 : saisie manuelle avec la case « sans téléphone », refusée si l'étudiant n'est pas présent", async () => {
    const refus = await request(app.getHttpServer())
      .post(`/seances/${seanceId}/presences`)
      .set("Cookie", cookieEnseignant)
      .send({ etudiantId: etudiant2.id, statut: "absent", sansTelephone: true })
      .expect(400);
    expect(refus.body.code).toBe("INVALIDE");

    const marque = await request(app.getHttpServer())
      .post(`/seances/${seanceId}/presences`)
      .set("Cookie", cookieEnseignant)
      .send({ etudiantId: etudiant2.id, statut: "present", sansTelephone: true })
      .expect(200);
    expect(marque.body).toHaveProperty("parentsNotifies");
    // Saisie à la main : tracée au journal avec l'étudiant visé ; le refus ci-dessus n'a rien écrit.
    const traces = await dataSource.query(`SELECT "details" FROM "journal_actions" WHERE "action" = 'presence_saisie' AND "cible" LIKE $1`, [`${etudiant2.identifiant}%`]);
    expect(traces).toEqual([{ details: "présent" }]);

    const appel = await request(app.getHttpServer()).get(`/seances/${seanceId}/appel`).set("Cookie", cookieEnseignant).expect(200);
    expect(appel.body.seance.id).toBe(seanceId);
    const ligne = appel.body.lignes.find((l: { etudiantId: string }) => l.etudiantId === etudiant2.id);
    expect(ligne.presence.statut).toBe("present");
    expect(ligne.presence.sansTelephone).toBe(true);
    expect(ligne.presence.modeValidation).toBe("manuel");
  });

  it("CU12, CU13 : la clôture matérialise un absent pour l'étudiant non pointé, refuse une seconde clôture", async () => {
    const cloture = await request(app.getHttpServer()).post(`/seances/${seanceId}/cloture`).set("Cookie", cookieEnseignant).expect(200);
    expect(cloture.body.statut).toBe("effectuee");
    // Le message « Séance clôturée : N absence(s) » du web et du mobile lit ce nombre.
    expect(typeof cloture.body.absencesCreees).toBe("number");
    expect(cloture.body).not.toHaveProperty("secretSeance");

    const appel = await request(app.getHttpServer()).get(`/seances/${seanceId}/appel`).set("Cookie", cookieEnseignant).expect(200);
    const ligneEtu3 = appel.body.lignes.find((l: { etudiantId: string }) => l.etudiantId === etudiant3.id);
    expect(ligneEtu3.presence.statut).toBe("absent");
    expect(ligneEtu3.presence.modeValidation).toBe("automatique");

    const echec = await request(app.getHttpServer()).post(`/seances/${seanceId}/cloture`).set("Cookie", cookieEnseignant).expect(400);
    expect(echec.body.code).toBe("INVALIDE");
  });

  it("CU17, CU18 : l'étudiant absent justifie, la scolarité valide, le fichier est protégé", async () => {
    const cookieEtu3 = await connexion(etudiant3.identifiant);
    const mesPresences = await request(app.getHttpServer()).get("/presences/moi").set("Cookie", cookieEtu3).expect(200);
    const presenceId = mesPresences.body[0].id as string;
    expect(mesPresences.body[0].statut).toBe("absent");

    const upload = await request(app.getHttpServer())
      .post(`/presences/${presenceId}/justificatif`)
      .set("Cookie", cookieEtu3)
      .field("motif", "Certificat médical")
      .attach("fichier", Buffer.from("%PDF-1.4 contenu de test"), { filename: "justif.pdf", contentType: "application/pdf" })
      .expect(201);
    expect(upload.body.statutValidationJustificatif).toBe("en_attente");

    const liste = await request(app.getHttpServer()).get("/justificatifs").set("Cookie", cookieScolarite).expect(200);
    expect(liste.body.some((p: { presenceId: string }) => p.presenceId === presenceId)).toBe(true);

    await request(app.getHttpServer()).post(`/presences/${presenceId}/decision`).set("Cookie", cookieScolarite).send({ decision: "valide" }).expect(200);

    // Le propriétaire peut lire le fichier...
    const fichierEtu = await request(app.getHttpServer()).get(`/fichiers/justificatifs/${presenceId}`).set("Cookie", cookieEtu3).expect(200);
    expect(fichierEtu.headers["content-type"]).toBe("application/pdf");
    // ...un autre étudiant non.
    const cookieEtu1 = await connexion(etudiant1.identifiant);
    await request(app.getHttpServer()).get(`/fichiers/justificatifs/${presenceId}`).set("Cookie", cookieEtu1).expect(403);
    // ...la scolarité oui.
    await request(app.getHttpServer()).get(`/fichiers/justificatifs/${presenceId}`).set("Cookie", cookieScolarite).expect(200);
  });

  describe("CU17 : justificatif à plusieurs pièces", () => {
    const pdf = (texte: string) => Buffer.from(`%PDF-1.4 ${texte}`);
    // Un JPEG minimal (la signature d'octets magiques suffit à la détection du type réel).
    const jpeg = () => Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00]);
    let cookieEtu3: string;
    let compteur = 0;

    /** Crée une nouvelle absence de l'étudiant 3 (une séance passée de plus) et renvoie l'id de sa présence. */
    async function nouvelleAbsence(): Promise<string> {
      const seances = dataSource.getRepository(SeanceEntity);
      compteur += 1;
      const seance = await seances.save(
        seances.create({ id: genererId("sea"), emploiDuTempsId, date: `2021-07-${String(10 + compteur).padStart(2, "0")}`, heureDebut: "08:00", heureFin: "10:00", statut: "effectuee" }),
      );
      const presenceId = genererId("pre");
      await dataSource.query(
        `INSERT INTO "presences" ("id","seanceId","etudiantId","statut","heureValidation","modeValidation","sansTelephone","parentNotifie") VALUES ($1,$2,$3,'absent',now(),'automatique',false,false)`,
        [presenceId, seance.id, etudiant3.id],
      );
      return presenceId;
    }
    const nbPieces = async (presenceId: string): Promise<number> =>
      (await dataSource.query(`SELECT count(*)::int AS n FROM "pieces_justificatif" WHERE "presenceId" = $1`, [presenceId]))[0].n;

    beforeAll(async () => {
      cookieEtu3 = await connexion(etudiant3.identifiant);
    });

    it("dépose 3 pièces d'un coup, chacune lisible par son propriétaire et la scolarité, pas par un tiers", async () => {
      const presenceId = await nouvelleAbsence();
      const depot = await request(app.getHttpServer())
        .post(`/presences/${presenceId}/justificatif`)
        .set("Cookie", cookieEtu3)
        .field("motif", "Certificat médical, recto-verso et ordonnance")
        .attach("fichiers", pdf("page-1"), { filename: "p1.pdf", contentType: "application/pdf" })
        .attach("fichiers", jpeg(), { filename: "p2.jpg", contentType: "image/jpeg" })
        .attach("fichiers", pdf("page-3"), { filename: "p3.pdf", contentType: "application/pdf" })
        .expect(201);
      expect(depot.body.statutValidationJustificatif).toBe("en_attente");
      expect(depot.body.fichiers).toHaveLength(3);
      expect(depot.body.fichierJustificatif).toBe(`fichiers/justificatifs/${presenceId}`); // ancien champ : pièce principale

      const [premiere, deuxieme] = depot.body.fichiers as { id: string; url: string }[];
      const lue = await request(app.getHttpServer()).get(`/${deuxieme.url}`).set("Cookie", cookieEtu3).expect(200);
      expect(lue.headers["content-type"]).toBe("image/jpeg");
      const principale = await request(app.getHttpServer()).get(`/fichiers/justificatifs/${presenceId}`).set("Cookie", cookieEtu3).expect(200);
      expect(principale.headers["content-type"]).toBe("application/pdf");
      await request(app.getHttpServer()).get(`/${premiere.url}`).set("Cookie", cookieScolarite).expect(200);
      await request(app.getHttpServer()).get(`/${deuxieme.url}`).set("Cookie", await connexion(etudiant1.identifiant)).expect(403);
      await request(app.getHttpServer()).get(`/fichiers/justificatifs/${presenceId}/pie_inconnue`).set("Cookie", cookieScolarite).expect(404);

      // La scolarité voit les 3 pièces dans sa liste, et l'historique de l'étudiant aussi.
      const liste = await request(app.getHttpServer()).get("/justificatifs").set("Cookie", cookieScolarite).expect(200);
      expect(liste.body.find((j: { presenceId: string }) => j.presenceId === presenceId).fichiers).toHaveLength(3);
      const moi = await request(app.getHttpServer()).get("/presences/moi").set("Cookie", cookieEtu3).expect(200);
      expect(moi.body.find((x: { id: string }) => x.id === presenceId).fichiers).toHaveLength(3);
    });

    it("accepte encore l'ancien envoi à pièce unique (champ « fichier »)", async () => {
      const presenceId = await nouvelleAbsence();
      const depot = await request(app.getHttpServer())
        .post(`/presences/${presenceId}/justificatif`)
        .set("Cookie", cookieEtu3)
        .field("motif", "Une seule pièce")
        .attach("fichier", pdf("seule"), { filename: "seule.pdf", contentType: "application/pdf" })
        .expect(201);
      expect(depot.body.fichiers).toHaveLength(1);
    });

    it("accepte une pièce annoncée sans type précis (application/octet-stream) si son contenu est autorisé", async () => {
      // Cas du téléphone qui joint un fichier sans type : seul le contenu réel décide, il n'y a pas d'incohérence.
      const presenceId = await nouvelleAbsence();
      const depot = await request(app.getHttpServer())
        .post(`/presences/${presenceId}/justificatif`)
        .set("Cookie", cookieEtu3)
        .field("motif", "Type générique")
        .attach("fichiers", jpeg(), { filename: "photo.jpg", contentType: "application/octet-stream" })
        .expect(201);
      expect(depot.body.fichiers).toHaveLength(1);
      const lue = await request(app.getHttpServer()).get(`/${depot.body.fichiers[0].url}`).set("Cookie", cookieEtu3).expect(200);
      expect(lue.headers["content-type"]).toBe("image/jpeg"); // le type réel, pas le type annoncé

      // Un contenu non autorisé reste refusé, même annoncé de façon générique.
      const autre = await nouvelleAbsence();
      await request(app.getHttpServer())
        .post(`/presences/${autre}/justificatif`)
        .set("Cookie", cookieEtu3)
        .field("motif", "Faux")
        .attach("fichiers", Buffer.from("MZ pas une image"), { filename: "x.bin", contentType: "application/octet-stream" })
        .expect(400);
    });

    it("refuse 6 pièces, un type invalide parmi d'autres, ou aucune pièce - sans rien enregistrer", async () => {
      const presenceId = await nouvelleAbsence();
      let requete = request(app.getHttpServer()).post(`/presences/${presenceId}/justificatif`).set("Cookie", cookieEtu3).field("motif", "Trop");
      for (let i = 0; i < 6; i++) requete = requete.attach("fichiers", pdf(`p${i}`), { filename: `p${i}.pdf`, contentType: "application/pdf" });
      const trop = await requete;
      expect([400, 413]).toContain(trop.status);

      const invalide = await request(app.getHttpServer())
        .post(`/presences/${presenceId}/justificatif`)
        .set("Cookie", cookieEtu3)
        .field("motif", "Un faux")
        .attach("fichiers", pdf("bon"), { filename: "bon.pdf", contentType: "application/pdf" })
        .attach("fichiers", Buffer.from("MZ pas une image"), { filename: "faux.jpg", contentType: "image/jpeg" })
        .expect(400);
      expect(invalide.body.code).toBe("INVALIDE");

      await request(app.getHttpServer()).post(`/presences/${presenceId}/justificatif`).set("Cookie", cookieEtu3).field("motif", "Rien").expect(400);

      expect(await nbPieces(presenceId)).toBe(0);
      const moi = await request(app.getHttpServer()).get("/presences/moi").set("Cookie", cookieEtu3).expect(200);
      expect(moi.body.find((x: { id: string }) => x.id === presenceId).statutValidationJustificatif).toBeNull();
    });

    it("le retrait supprime toutes les pièces ; un justificatif refusé peut être redéposé et remplace l'ancien", async () => {
      const presenceId = await nouvelleAbsence();
      const deposer = (n: number) => {
        let r = request(app.getHttpServer()).post(`/presences/${presenceId}/justificatif`).set("Cookie", cookieEtu3).field("motif", "Essai");
        for (let i = 0; i < n; i++) r = r.attach("fichiers", pdf(`x${i}`), { filename: `x${i}.pdf`, contentType: "application/pdf" });
        return r;
      };
      await deposer(2).expect(201);
      await deposer(1).expect(400); // déjà en cours de traitement
      await request(app.getHttpServer()).delete(`/presences/${presenceId}/justificatif`).set("Cookie", cookieEtu3).expect(204);
      expect(await nbPieces(presenceId)).toBe(0);

      await deposer(2).expect(201);
      // Un refus sans motif est refusé : l'étudiant doit savoir pourquoi.
      const sansMotif = await request(app.getHttpServer()).post(`/presences/${presenceId}/decision`).set("Cookie", cookieScolarite).send({ decision: "refuse" }).expect(400);
      expect(sansMotif.body.code).toBe("INVALIDE");
      await request(app.getHttpServer())
        .post(`/presences/${presenceId}/decision`)
        .set("Cookie", cookieScolarite)
        .send({ decision: "refuse", motif: "  Certificat illisible : merci de le reprendre en entier.  " })
        .expect(200);
      const vue = (await request(app.getHttpServer()).get("/presences/moi").set("Cookie", cookieEtu3).expect(200)).body.find((x: { id: string }) => x.id === presenceId);
      expect(vue.motifRefus).toBe("Certificat illisible : merci de le reprendre en entier."); // nettoyé, lisible par l'étudiant
      const liste = (await request(app.getHttpServer()).get("/justificatifs?statut=refuse").set("Cookie", cookieScolarite).expect(200)).body;
      expect(liste.find((j: { presenceId: string }) => j.presenceId === presenceId).motifRefus).toBe("Certificat illisible : merci de le reprendre en entier.");
      const [{ brut }] = await dataSource.query(`SELECT "motifRefusJustificatif" AS brut FROM "presences" WHERE "id" = $1`, [presenceId]);
      expect(brut).not.toContain("illisible"); // chiffré en base

      const nouveau = await deposer(3).expect(201); // refusé : l'étudiant peut en déposer un nouveau
      expect(nouveau.body.fichiers).toHaveLength(3);
      expect(nouveau.body.statutValidationJustificatif).toBe("en_attente");
      const apres = (await request(app.getHttpServer()).get("/presences/moi").set("Cookie", cookieEtu3).expect(200)).body.find((x: { id: string }) => x.id === presenceId);
      expect(apres.motifRefus).toBeNull(); // le nouveau dépôt efface l'ancien motif de refus
      expect(await nbPieces(presenceId)).toBe(3);

      // RG24 : trois dépôts au plus (le retiré compte) ; au troisième refus, l'absence reste non justifiée.
      expect(apres.depotsRestants).toBe(0);
      await request(app.getHttpServer()).post(`/presences/${presenceId}/decision`).set("Cookie", cookieScolarite).send({ decision: "refuse", motif: "Toujours illisible" }).expect(200);
      const quatrieme = await deposer(1).expect(400);
      expect(quatrieme.body.erreur).toContain("limite");

      // RG24 : 7 jours pour justifier ; passé ce délai, le dépôt est refusé.
      const ancienne = await nouvelleAbsence();
      await dataSource.query(`UPDATE "presences" SET "heureValidation" = now() - interval '8 days' WHERE "id" = $1`, [ancienne]);
      const vueAncienne = (await request(app.getHttpServer()).get("/presences/moi").set("Cookie", cookieEtu3).expect(200)).body.find((x: { id: string }) => x.id === ancienne);
      expect(new Date(vueAncienne.justifiableJusquau).getTime()).toBeLessThan(Date.now());
      const tardif = await request(app.getHttpServer())
        .post(`/presences/${ancienne}/justificatif`)
        .set("Cookie", cookieEtu3)
        .field("motif", "Trop tard")
        .attach("fichiers", pdf("t"), { filename: "t.pdf", contentType: "application/pdf" })
        .expect(400);
      expect(tardif.body.erreur).toContain("délai");
    });
  });

  it("CU13 : le planificateur clôture automatiquement une séance dont l'heure de fin est dépassée", async () => {
    const seances = dataSource.getRepository(SeanceEntity);
    const enRetard = await seances.save(
      seances.create({
        id: genererId("sea"),
        emploiDuTempsId,
        date: "2021-06-15", // date arbitraire, distincte de celle déjà utilisée par ce créneau
        heureDebut: "08:00",
        heureFin: "08:01", // déjà dépassée : le tick du planificateur (5s) doit la clôturer
        statut: "en_cours",
        horodatageDemarrage: new Date(),
      }),
    );

    // Le vrai job planifié tourne dans cette même app (ScheduleModule, AppModule complet) - on attend son
    // prochain passage plutôt que d'appeler le service directement, pour tester le câblage réel bout en bout.
    let cloturee = false;
    for (let essai = 0; essai < 6 && !cloturee; essai++) {
      await new Promise((resolve) => setTimeout(resolve, 2_000));
      const relue = await seances.findOne({ where: { id: enRetard.id } });
      cloturee = relue?.statut === "effectuee";
    }
    expect(cloturee).toBe(true);
  }, 20_000);

  describe("scan différé (hors ligne)", () => {
    let seanceDiffereeId: string;
    let secretSeance: string;
    let horodatageDemarrage: Date;
    let heureFinDate: Date;
    let etuA: { id: string; identifiant: string };
    let etuB: { id: string; identifiant: string };

    beforeAll(async () => {
      const seances = dataSource.getRepository(SeanceEntity);
      // Date arbitraire et fixe (distincte des autres séances de ce créneau dans ce fichier, pour l'index
      // unique) plutôt que "maintenant" : la fenêtre de validité du QR différé ne dépend jamais de l'horloge
      // de vérification (voir `qrSigneDansLaFenetre`), un scénario figé dans le passé est donc tout aussi valide.
      const dateSeance = "2022-03-10";
      horodatageDemarrage = combinerDateHeure(dateSeance, "10:00");
      heureFinDate = combinerDateHeure(dateSeance, "10:15"); // déjà clôturée avant même le premier sync
      secretSeance = genererSecretSeance();
      const seance = await seances.save(
        seances.create({
          id: genererId("sea"),
          emploiDuTempsId,
          date: dateSeance,
          heureDebut: formatHeure(horodatageDemarrage),
          heureFin: formatHeure(heureFinDate),
          statut: "effectuee",
          horodatageDemarrage,
          horodatageCloture: heureFinDate,
          secretSeance,
        }),
      );
      seanceDiffereeId = seance.id;

      etuA = await creerEtudiant("differeA");
      etuB = await creerEtudiant("differeB");
      await inscrire(etuA);
      await inscrire(etuB);
    });

    function contenuPour(instant: Date): string {
      const tranche = trancheTemporelle(instant);
      return construireQRSigne(seanceDiffereeId, tranche, calculerHmacQR(secretSeance, seanceDiffereeId, tranche));
    }

    it("accepte un scan différé dans la fenêtre de la séance, même après sa clôture, et reste idempotent au rejeu", async () => {
      const cookieA = await connexion(etuA.identifiant);
      const instantScan = new Date(horodatageDemarrage.getTime() + 5 * 60_000);
      const item = {
        idLocal: "local-1",
        contenu: contenuPour(instantScan),
        lat: CAMPUS.lat,
        lng: CAMPUS.lng,
        identifiantAppareil: "appareil-differe-A",
        horodatageScan: instantScan.toISOString(),
      };

      const premier = await request(app.getHttpServer()).post("/pointage/scan-differe").set("Cookie", cookieA).send({ scans: [item] }).expect(200);
      expect(premier.body).toEqual([{ idLocal: "local-1", ok: true, deja: false }]);

      const rejoue = await request(app.getHttpServer()).post("/pointage/scan-differe").set("Cookie", cookieA).send({ scans: [item] }).expect(200);
      expect(rejoue.body).toEqual([{ idLocal: "local-1", ok: true, deja: true }]);
    });

    it("isole les échecs par item dans un même lot, envoyé dans le désordre", async () => {
      const cookieB = await connexion(etuB.identifiant);
      const instantValide = new Date(horodatageDemarrage.getTime() + 10 * 60_000);
      const instantHorsFenetre = new Date(heureFinDate.getTime() + 60 * 60_000); // largement après la grâce de 5 min

      const itemTardif = {
        idLocal: "local-tardif",
        contenu: contenuPour(instantHorsFenetre),
        lat: CAMPUS.lat,
        lng: CAMPUS.lng,
        identifiantAppareil: "appareil-differe-B",
        horodatageScan: instantHorsFenetre.toISOString(),
      };
      const itemValide = {
        idLocal: "local-valide",
        contenu: contenuPour(instantValide),
        lat: CAMPUS.lat,
        lng: CAMPUS.lng,
        identifiantAppareil: "appareil-differe-B",
        horodatageScan: instantValide.toISOString(),
      };

      // Envoyés dans le désordre (le plus tardif en premier) : le serveur doit les trier par horodatageScan
      // avant traitement - un échec sur l'un ne doit jamais affecter le résultat de l'autre.
      const reponse = await request(app.getHttpServer())
        .post("/pointage/scan-differe")
        .set("Cookie", cookieB)
        .send({ scans: [itemTardif, itemValide] })
        .expect(200);

      const parId = new Map<string, unknown>(reponse.body.map((r: { idLocal: string }) => [r.idLocal, r]));
      expect(parId.get("local-valide")).toEqual({ idLocal: "local-valide", ok: true, deja: false });
      expect(parId.get("local-tardif")).toEqual({ idLocal: "local-tardif", ok: false, code: "QR_EXPIRE" });
    });

    it("empêche un même appareil d'être pinné à deux comptes différents via le scan différé", async () => {
      // "appareil-differe-A" a déjà été pinné à etuA par le premier test de ce bloc - un compte jamais pinné
      // qui tente de synchroniser un scan avec le même identifiant doit être refusé, exactement comme en ligne.
      const etuC = await creerEtudiant("differeC");
      await inscrire(etuC);
      const cookieC = await connexion(etuC.identifiant);
      const instant = new Date(horodatageDemarrage.getTime() + 15 * 60_000);
      const item = {
        idLocal: "local-fraude",
        contenu: contenuPour(instant),
        lat: CAMPUS.lat,
        lng: CAMPUS.lng,
        identifiantAppareil: "appareil-differe-A",
        horodatageScan: instant.toISOString(),
      };

      const reponse = await request(app.getHttpServer()).post("/pointage/scan-differe").set("Cookie", cookieC).send({ scans: [item] }).expect(200);
      expect(reponse.body).toEqual([{ idLocal: "local-fraude", ok: false, code: "APPAREIL_DEJA_UTILISE" }]);
    });

    it("refuse un QR hors ligne qui n'était plus affiché à l'heure du scan, ou une heure de scan dans le futur", async () => {
      const etuD = await creerEtudiant("differeD");
      await inscrire(etuD);
      const cookieD = await connexion(etuD.identifiant);
      const instantPhoto = new Date(horodatageDemarrage.getTime() + 2 * 60_000);
      const instantScan = new Date(horodatageDemarrage.getTime() + 6 * 60_000); // photo relayée 4 min plus tard
      const base = { lat: CAMPUS.lat, lng: CAMPUS.lng, identifiantAppareil: "appareil-differe-D" };
      const futur = new Date(Date.now() + 10 * 60_000);

      const reponse = await request(app.getHttpServer())
        .post("/pointage/scan-differe")
        .set("Cookie", cookieD)
        .send({
          scans: [
            { ...base, idLocal: "local-photo", contenu: contenuPour(instantPhoto), horodatageScan: instantScan.toISOString() },
            { ...base, idLocal: "local-futur", contenu: contenuPour(instantPhoto), horodatageScan: futur.toISOString() },
          ],
        })
        .expect(200);

      const parId = new Map<string, unknown>(reponse.body.map((r: { idLocal: string }) => [r.idLocal, r]));
      expect(parId.get("local-photo")).toEqual({ idLocal: "local-photo", ok: false, code: "QR_EXPIRE" });
      expect(parId.get("local-futur")).toEqual({ idLocal: "local-futur", ok: false, code: "QR_EXPIRE" });
    });
  });
});
