import { ajouterJours, aujourdhui as dateDuJour } from "../src/common/util/dates.js";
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
import { hacherMotDePasse } from "../src/auth/securite.js";
import { genererId } from "../src/common/util/id-generator.js";
import { SeanceEntity } from "../src/planification/entities/seance.entity.js";
import { ContenuNotionnelEntity } from "../src/planification/entities/contenu-notionnel.entity.js";
import { numeroTest } from "./utils/numeros.js";

const JOURS_FR = ["dimanche", "lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi"] as const;
function formatDate(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
function formatHeure(d: Date): string {
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}
/** Trait droit suffisamment long/étendu pour passer `erreurSignature` - liste PLATE `x1,y1,x2,y2,…`,
 * jamais un tableau de paires `[x,y]` (voir suivi/signature.ts). */
function traitValide(): unknown[] {
  const points: number[] = [];
  for (let i = 0; i <= 20; i++) points.push(50 + i * 15, 50);
  return [points];
}

// Le semestre de ce fichier ne dure qu'aujourd'hui et le créneau doit démarrer "maintenant" (séance en cours,
// horodatages réels) : aucun jour de repli possible si aujourd'hui est un dimanche, puisque `JOURS` (backend)
// n'autorise pas de cours ce jour-là - plutôt que fausser le scénario, ce fichier est sauté ce jour précis.
describe.skipIf(new Date().getDay() === 0)("Suivi (e2e)", () => {
  let app: INestApplication;

  // Classes et salles : créées par la division de la scolarité et des examens (RG14).
  let cookieSco: string | undefined;
  const sco = async () => (cookieSco ??= await connexionScolarite(app));
  let dataSource: DataSource;
  let utilisateurs: Repository<UtilisateurEntity>;

  const idsUtilisateurs: string[] = [];
  let ueId: string;
  let uniteId: string;
  let contenuId: string;
  let inscriptionId: string;
  let cookieDirection: string;
  let cookieScolarite: string;
  let cookieEnseignant: string;
  let enseignantId: string;
  let etudiant: { id: string; identifiant: string };
  let cookieEtudiant: string;
  let classeId: string;
  let anneeId: string;
  let classeAnneeId: string;
  let seanceId: string;
  let emploiDuTempsId: string;
  let ficheId: string;

  async function connexion(identifiant: string): Promise<string> {
    const r = await request(app.getHttpServer()).post("/auth/connexion").send({ identifiant, motDePasse: "Azerty12" }).expect(200);
    const cookie = r.headers["set-cookie"];
    return (Array.isArray(cookie) ? cookie[0] : cookie) as string;
  }

  async function creerPersonnel(fonction: "Direction" | "Gestionnaire de scolarité") {
    const p = utilisateurs.manager.create(PersonnelAdministratifEntity, {
      id: genererId("usr"),
      identifiant: `e2e_sv_${fonction === "Direction" ? "dir" : "scol"}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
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

  beforeAll(async () => {
    app = await creerAppDeTest();
    dataSource = app.get<DataSource>(getDataSourceToken());
    utilisateurs = dataSource.getRepository(UtilisateurEntity);

    cookieDirection = await connexion(await creerPersonnel("Direction"));
    cookieScolarite = await connexion(await creerPersonnel("Gestionnaire de scolarité"));

    const identifiantEns = `e2e_sv_ens_${Date.now()}`;
    const ens = utilisateurs.manager.create(EnseignantEntity, {
      id: genererId("usr"),
      identifiant: identifiantEns,
      nom: "Enseignant",
      prenom: "Test",
      contact: numeroTest(),
      matricule: identifiantEns,
      specialite: "Info",
      statutCompte: "actif",
      motDePasseHash: await hacherMotDePasse("Azerty12"),
    });
    await utilisateurs.manager.save(ens);
    idsUtilisateurs.push(ens.id);
    enseignantId = ens.id;
    cookieEnseignant = await connexion(identifiantEns);

    const identifiantEtu = `e2e_sv_etu_${Date.now()}`;
    const etu = utilisateurs.manager.create(EtudiantEntity, {
      id: genererId("usr"),
      identifiant: identifiantEtu,
      nom: "Etudiant",
      prenom: "Delegue",
      contact: numeroTest(),
      matricule: identifiantEtu,
      dateNaissance: "2003-01-01",
      statutCompte: "actif",
      motDePasseHash: await hacherMotDePasse("Azerty12"),
    });
    await utilisateurs.manager.save(etu);
    idsUtilisateurs.push(etu.id);
    etudiant = { id: etu.id, identifiant: identifiantEtu };
    cookieEtudiant = await connexion(identifiantEtu);

    // Structure (modèle v7) : parcours de licence, semestre S5 de la Licence 3, salle puis classe de L3.
    const suffixe = Date.now();
    const cycle = await request(app.getHttpServer()).post("/cycles").set("Cookie", cookieDirection).send({ nom: `Licence SV ${suffixe}`, code: `LSV${suffixe}`, nbAnnees: 3 }).expect(201);
    const filiere = await request(app.getHttpServer())
      .post("/filieres")
      .set("Cookie", cookieDirection)
      .send({ nom: `Informatique SV ${suffixe}`, code: `INFSV${suffixe}` })
      .expect(201);
    const parcours = await request(app.getHttpServer())
      .post("/parcours")
      .set("Cookie", cookieDirection)
      .send({ nom: "Génie logiciel", code: `GLSV${suffixe}`, troncCommun: false, filiereId: filiere.body.id, cycleId: cycle.body.id })
      .expect(201);

    const s5 = (
      await request(app.getHttpServer())
        .post("/semestres")
        .set("Cookie", cookieDirection)
        .send({ filiereId: filiere.body.id, cycleId: cycle.body.id, niveauId: "niv_L3", parcoursId: parcours.body.id, numero: 5 })
        .expect(201)
    ).body.id as string;

    const salle = await request(app.getHttpServer()).post("/salles").set("Cookie", await sco()).send({ nom: "A101SV", capacite: 30 }).expect(201);
    const classe = await request(app.getHttpServer())
      .post("/classes")
      .set("Cookie", await sco())
      .send({ codeMatricule: "LC", nom: `L3 GL SV ${suffixe}`, filiereId: filiere.body.id, cycleId: cycle.body.id, parcoursId: parcours.body.id, niveauId: "niv_L3" })
      .expect(201);
    classeId = classe.body.id;

    const maintenant = new Date();
    const debut = new Date(maintenant.getTime() - 5 * 60_000);
    const fin = new Date(maintenant.getTime() + 55 * 60_000);
    const aujourdhui = formatDate(maintenant);

    // L'année et son semestre S5, qui ne dure qu'aujourd'hui.
    const annee = await request(app.getHttpServer())
      .post("/annees")
      .set("Cookie", cookieDirection)
      .send({ libelle: "Test", dateDebut: "2020-01-01", dateFin: "2030-12-31", semestres: [{ semestreId: s5, dateDebut: aujourdhui, dateFin: aujourdhui }] })
      .expect(201);
    anneeId = annee.body.id;
    // La classe est ouverte pour l'année, dans sa salle.
    classeAnneeId = (await request(app.getHttpServer()).post("/classes-annees").set("Cookie", await sco()).send({ classeId, anneeId, salleId: salle.body.id }).expect(201)).body.id;
    const referentiel = await request(app.getHttpServer()).get("/referentiel").set("Cookie", cookieDirection).expect(200);
    const semestreAnnee = referentiel.body.annees
      .find((a: { id: string }) => a.id === anneeId)
      .semestres.find((s: { semestreId: string }) => s.semestreId === s5) as { id: string };

    const unite = await request(app.getHttpServer())
      .post("/unites")
      .set("Cookie", cookieDirection)
      .send({ parcoursId: parcours.body.id, anneeId, semestreId: s5, code: `UESV-${suffixe}`, nom: `Réseaux et systèmes ${suffixe}` })
      .expect(201);
    uniteId = unite.body.id;
    const ue = await request(app.getHttpServer())
      .post("/ues")
      .set("Cookie", cookieDirection)
      .send({ uniteId: unite.body.id, nom: "Réseaux", code: `RESSV-${suffixe}`, volumeHoraire: 40 })
      .expect(201);
    ueId = ue.body.id;

    const contenu = await request(app.getHttpServer())
      .post("/contenus")
      .set("Cookie", cookieDirection)
      .send({ ecueId: ueId, titre: "Introduction", objectifPedagogique: "Comprendre le modèle OSI", ordre: 1 })
      .expect(201);
    contenuId = contenu.body.id;

    const creneau = await request(app.getHttpServer())
      .post("/creneaux")
      .set("Cookie", cookieDirection)
      .send({ jour: JOURS_FR[maintenant.getDay()], heureDebut: formatHeure(debut), heureFin: formatHeure(fin), ueId, enseignantId, classeId })
      .expect(201);
    emploiDuTempsId = creneau.body.id;

    await request(app.getHttpServer()).post(`/semestres-annees/${semestreAnnee.id}/publication`).set("Cookie", cookieDirection).expect(200);
    const seance = await dataSource.getRepository(SeanceEntity).findOne({ where: { emploiDuTempsId } });
    seanceId = seance!.id;

    const inscription = await request(app.getHttpServer())
      .post("/inscriptions")
      .set("Cookie", cookieScolarite)
      .send({ etudiantId: etudiant.id, classeId, anneeId, dateInscription: "2020-01-01" })
      .expect(201);
    inscriptionId = inscription.body.id;

    await request(app.getHttpServer()).post(`/seances/${seanceId}/demarrage`).set("Cookie", cookieEnseignant).expect(200);
  });

  afterAll(async () => {
    await dataSource.query('DELETE FROM "fiches_de_cours"');
    await dataSource.query('DELETE FROM "bureaux_de_classe"');
    await dataSource.query('DELETE FROM "presences"'); // la clôture de séance matérialise les absences
    await dataSource.query('DELETE FROM "inscriptions"');
    await dataSource.query('DELETE FROM "seances"');
    await dataSource.query('DELETE FROM "emplois_du_temps"');
    await dataSource.query('DELETE FROM "contenus_notionnels"');
    await dataSource.query('DELETE FROM "ues"');
    await dataSource.query('DELETE FROM "ues_annees"');
    await dataSource.query('DELETE FROM "unites_enseignement"');
    await dataSource.query('DELETE FROM "classes_annees"');
    await dataSource.query('DELETE FROM "classes"');
    await dataSource.query('DELETE FROM "semestres_annees"');
    await dataSource.query('DELETE FROM "semestres"');
    await dataSource.query('DELETE FROM "parcours"');
    await dataSource.query('DELETE FROM "filieres"');
    await dataSource.query('DELETE FROM "cycles"');
    // Le catalogue des niveaux n'est jamais supprimé ; les semestres partent avec leurs parcours.
    await dataSource.query('DELETE FROM "annees_academiques"');
    await dataSource.query('DELETE FROM "salles"');
    if (idsUtilisateurs.length > 0) await utilisateurs.delete(idsUtilisateurs);
    await app.close();
  });

  it("refuse la soumission d'une fiche par un étudiant sans mandat", async () => {
    const r = await request(app.getHttpServer())
      .post(`/seances/${seanceId}/fiche`)
      .set("Cookie", cookieEtudiant)
      .send({ contenuTraite: "Introduction aux réseaux", remarques: "", contenuIds: [contenuId] })
      .expect(403);
    expect(r.body.code).toBe("INTERDIT");
  });

  it("CU2, CU3 : le délégué élu soumet la fiche, l'enseignant la signe après un premier tracé rejeté", async () => {
    // Le profil porte la classe et le mandat : c'est lui qui affiche l'espace Délégué (web et mobile).
    const avant = await request(app.getHttpServer()).get("/auth/moi").set("Cookie", cookieEtudiant).expect(200);
    expect(avant.body.profil).toMatchObject({ estDelegue: false, classeId, classeAnneeId });

    await request(app.getHttpServer())
      .post("/bureaux")
      .set("Cookie", cookieScolarite)
      .send({ inscriptionId, role: "delegue", dateElection: "2020-09-01" })
      .expect(201);

    const apres = await request(app.getHttpServer()).get("/auth/moi").set("Cookie", cookieEtudiant).expect(200);
    expect(apres.body.profil).toMatchObject({ estDelegue: true, classeId, classeAnneeId });

    const soumission = await request(app.getHttpServer())
      .post(`/seances/${seanceId}/fiche`)
      .set("Cookie", cookieEtudiant)
      .send({ contenuTraite: "Introduction aux réseaux, modèle OSI", remarques: "RAS", contenuIds: [contenuId] })
      .expect(200);
    ficheId = soumission.body.id;
    expect(soumission.body.statutSignature).toBe("en_attente");
    // Le contenu coché devient la ligne « • Introduction » en tête du contenu traité.
    expect(soumission.body.contenuTraite).toBe("• Introduction\nIntroduction aux réseaux, modèle OSI");
    expect(soumission.body.contenuIds).toEqual([contenuId]);
    // Rédigée au titre du mandat de délégué ; signée par l'enseignant qui fait la séance.
    expect(soumission.body.redacteur).toMatchObject({ id: etudiant.id, role: "delegue" });
    expect(soumission.body.signataire.id).toBe(enseignantId);

    const aSigner = await request(app.getHttpServer()).get("/fiches?statut=en_attente").set("Cookie", cookieEnseignant).expect(200);
    expect(aSigner.body.some((f: { id: string }) => f.id === ficheId)).toBe(true);

    const toutes = await request(app.getHttpServer()).get("/fiches?statut=toutes").set("Cookie", cookieEnseignant).expect(200);
    expect(toutes.body.some((f: { id: string }) => f.id === ficheId)).toBe(true);

    const rejet = await request(app.getHttpServer())
      .post(`/fiches/${ficheId}/signature`)
      .set("Cookie", cookieEnseignant)
      .send({ traits: [[[100, 100]]] }) // un point isolé : rejeté par erreurSignature
      .expect(400);
    expect(rejet.body.code).toBe("INVALIDE");

    const signature = await request(app.getHttpServer()).post(`/fiches/${ficheId}/signature`).set("Cookie", cookieEnseignant).send({ traits: traitValide() }).expect(200);
    expect(signature.body.statutSignature).toBe("signe");
    expect(signature.body.signature).toBeTruthy();
    expect(signature.body.referenceSignature).toMatch(/^[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{4}$/);

    // Clôture de l'unique séance du semestre de test (elle devient « effectuée »).
    await request(app.getHttpServer()).post(`/seances/${seanceId}/cloture`).set("Cookie", cookieEnseignant).expect(200);
  });

  it("refuse toute modification d'une fiche déjà signée", async () => {
    const r = await request(app.getHttpServer())
      .post(`/seances/${seanceId}/fiche`)
      .set("Cookie", cookieEtudiant)
      .send({ contenuTraite: "Tentative de modification", remarques: "", contenuIds: [contenuId] })
      .expect(400);
    expect(r.body.code).toBe("INVALIDE");
  });

  it("Le programme d'un ECUE est figé dès qu'une de ses séances a eu lieu", async () => {
    const refus = (r: { body: { code: string } }) => expect(r.body.code).toBe("INVALIDE");
    refus(await request(app.getHttpServer()).post("/contenus").set("Cookie", cookieDirection).send({ ecueId: ueId, titre: "Ajout tardif", objectifPedagogique: "x", ordre: 9 }).expect(400));
    refus(await request(app.getHttpServer()).patch(`/contenus/${contenuId}`).set("Cookie", cookieDirection).send({ titre: "Renommé" }).expect(400));
    refus(await request(app.getHttpServer()).post(`/contenus/${contenuId}/deplacement`).set("Cookie", cookieDirection).send({ ordre: 5 }).expect(400));
    refus(await request(app.getHttpServer()).delete(`/contenus/${contenuId}`).set("Cookie", cookieDirection).expect(400));
    // Seule la division des affaires pédagogiques saisit les contenus notionnels.
    await request(app.getHttpServer()).post("/contenus").set("Cookie", cookieEnseignant).send({ ecueId: ueId, titre: "Autre", objectifPedagogique: "x", ordre: 2 }).expect(403);
  });

  it("CU21, CU23 : la progression et l'avancement reflètent le contenu notionnel traité par la fiche signée", async () => {
    const progression = await request(app.getHttpServer()).get(`/progression?ueId=${ueId}`).set("Cookie", cookieEnseignant).expect(200);
    const ligne = progression.body.contenus.find((c: { id: string }) => c.id === contenuId);
    expect(ligne).toMatchObject({ statut: "termine", traite: true });
    expect(progression.body.tauxContenus).toBe(100);
    // Avancement horaire : 1 h de séance à fiche signée sur 40 h de volume horaire.
    expect(progression.body.heuresSignees).toBe(1);
    expect(progression.body.taux).toBe(Math.round((1 / 40) * 100));

    const avancement = await request(app.getHttpServer()).get("/avancement").set("Cookie", cookieDirection).expect(200);
    const ligneAvancement = avancement.body.find((a: { ue: { id: string } }) => a.ue.id === ueId);
    expect(ligneAvancement).toMatchObject({ contenusTotal: 1, contenusNonTraites: 0 });
  });

  it("CU25 : l'assistant répond sur l'avancement d'un cours ; l'étudiant n'y a pas accès", async () => {
    const { body: progression } = await request(app.getHttpServer()).get(`/progression?ueId=${ueId}`).set("Cookie", cookieEnseignant).expect(200);
    const question = `Où en est ${progression.ue.nom} ?`;
    const reponse = await request(app.getHttpServer()).post("/assistant/avancement").set("Cookie", cookieEnseignant).send({ question }).expect(200);
    expect(reponse.body.paragraphes.join(" ")).toContain(progression.ue.nom);
    expect(Array.isArray(reponse.body.suggestions)).toBe(true);
    const division = await request(app.getHttpServer()).post("/assistant/avancement").set("Cookie", cookieDirection).send({ question: "Quels cours sont en retard ?" }).expect(200);
    expect(division.body.paragraphes.length).toBeGreaterThan(0);
    await request(app.getHttpServer()).post("/assistant/avancement").set("Cookie", cookieEtudiant).send({ question }).expect(403);
    await request(app.getHttpServer()).post("/assistant/avancement").set("Cookie", cookieEnseignant).send({ question: "" }).expect(400);
  });

  it("CU6 : le cahier de texte de la classe contient la fiche signée", async () => {
    const cahier = await request(app.getHttpServer()).get("/cahier-de-texte").set("Cookie", cookieEtudiant).expect(200);
    const entree = cahier.body.find((e: { seance: { id: string } }) => e.seance.id === seanceId);
    expect(entree?.fiche?.contenuTraite).toBe("• Introduction\nIntroduction aux réseaux, modèle OSI");
    expect(entree?.fiche?.contenuIds).toEqual([contenuId]);
  });

  it("CU3 : contestation d'une fiche en attente, puis re-soumission qui relance le circuit", async () => {
    // Une deuxième séance du même créneau (date arbitraire), pour ne pas rejouer sur la fiche déjà signée.
    const seances = dataSource.getRepository(SeanceEntity);
    const seance2 = await seances.save(
      seances.create({ id: genererId("sea"), emploiDuTempsId, date: ajouterJours(dateDuJour(), -1), heureDebut: "08:00", heureFin: "10:00", statut: "effectuee", horodatageCloture: new Date() }),
    );

    const soumission = await request(app.getHttpServer())
      .post(`/seances/${seance2.id}/fiche`)
      .set("Cookie", cookieEtudiant)
      .send({ contenuTraite: "Contenu à contester", remarques: "", contenuIds: [contenuId] })
      .expect(200);
    const fiche2Id = soumission.body.id as string;
    expect(soumission.body.statutSignature).toBe("en_attente");

    const contestation = await request(app.getHttpServer()).post(`/fiches/${fiche2Id}/contestation`).set("Cookie", cookieEnseignant).send({ motif: "Contenu incomplet" }).expect(200);
    expect(contestation.body.statutSignature).toBe("conteste");
    expect(contestation.body.motifContestation).toBe("Contenu incomplet");

    // Une fiche déjà signée ne peut plus être contestée.
    const echecContestationSignee = await request(app.getHttpServer()).post(`/fiches/${ficheId}/contestation`).set("Cookie", cookieEnseignant).send({ motif: "Trop tard" }).expect(400);
    expect(echecContestationSignee.body.code).toBe("INVALIDE");

    // Le délégué corrige et re-soumet : le circuit repart à zéro.
    const reSoumission = await request(app.getHttpServer())
      .post(`/seances/${seance2.id}/fiche`)
      .set("Cookie", cookieEtudiant)
      .send({ contenuTraite: "Contenu corrigé", remarques: "", contenuIds: [contenuId] })
      .expect(200);
    expect(reSoumission.body.statutSignature).toBe("en_attente");
    expect(reSoumission.body.motifContestation).toBeNull();
    expect(reSoumission.body.soumissionsRestantes).toBe(1);

    // RG27 : trois soumissions au plus ; à la troisième, la fiche ne peut plus être contestée ni modifiée.
    await request(app.getHttpServer()).post(`/fiches/${fiche2Id}/contestation`).set("Cookie", cookieEnseignant).send({ motif: "Encore incomplet" }).expect(200);
    const troisieme = await request(app.getHttpServer())
      .post(`/seances/${seance2.id}/fiche`)
      .set("Cookie", cookieEtudiant)
      .send({ contenuTraite: "Contenu corrigé une seconde fois", remarques: "", contenuIds: [contenuId] })
      .expect(200);
    expect(troisieme.body.soumissionsRestantes).toBe(0);
    await request(app.getHttpServer()).post(`/fiches/${fiche2Id}/contestation`).set("Cookie", cookieEnseignant).send({ motif: "Une fois de plus" }).expect(400);
    await request(app.getHttpServer())
      .post(`/seances/${seance2.id}/fiche`)
      .set("Cookie", cookieEtudiant)
      .send({ contenuTraite: "Quatrième version", remarques: "", contenuIds: [contenuId] })
      .expect(400);
  });

  it("CU2 : le délégué coche des contenus notionnels, écrit un texte libre, ou les deux ; jamais ni l'un ni l'autre", async () => {
    const seances = dataSource.getRepository(SeanceEntity);
    const seance3 = await seances.save(
      seances.create({ id: genererId("sea"), emploiDuTempsId, date: ajouterJours(dateDuJour(), -7), heureDebut: "08:00", heureFin: "10:00", statut: "effectuee", horodatageCloture: new Date() }),
    );

    // Ni texte (vide ou fait d'espaces) ni contenu coché : refusé.
    const vide = await request(app.getHttpServer())
      .post(`/seances/${seance3.id}/fiche`)
      .set("Cookie", cookieEtudiant)
      .send({ contenuTraite: "   ", remarques: "", contenuIds: [] })
      .expect(400);
    expect(vide.body.code).toBe("INVALIDE");

    // Texte rédigé, aucun contenu coché : acceptée, en attente de signature, sans contenu notionnel associé.
    const sansContenu = await request(app.getHttpServer())
      .post(`/seances/${seance3.id}/fiche`)
      .set("Cookie", cookieEtudiant)
      .send({ contenuTraite: "Correction du devoir et révision du modèle OSI", remarques: "", contenuIds: [] })
      .expect(200);
    expect(sansContenu.body.statutSignature).toBe("en_attente");
    expect(sansContenu.body.contenuIds).toEqual([]);
    expect(sansContenu.body.contenuTraite).toBe("Correction du devoir et révision du modèle OSI");
  });

  it("CU2 : au-delà de sept jours après la séance, la fiche ne se rédige plus et la séance quitte la liste du délégué", async () => {
    const seances = dataSource.getRepository(SeanceEntity);
    const ancienne = await seances.save(
      seances.create({ id: genererId("sea"), emploiDuTempsId, date: ajouterJours(dateDuJour(), -8), heureDebut: "08:00", heureFin: "10:00", statut: "effectuee", horodatageCloture: new Date() }),
    );
    const refus = await request(app.getHttpServer())
      .post(`/seances/${ancienne.id}/fiche`)
      .set("Cookie", cookieEtudiant)
      .send({ contenuTraite: "Trop tard", remarques: "", contenuIds: [] })
      .expect(400);
    expect(refus.body.erreur).toContain("7 jours");
    const liste = await request(app.getHttpServer()).get("/delegue/seances").set("Cookie", cookieEtudiant).expect(200);
    expect(liste.body.map((x: { id: string }) => x.id)).not.toContain(ancienne.id);
  });

  it("Sous-contenus : création sous un contenu du même ECUE, sans boucle ni changement d'ECUE", async () => {
    const http = () => request(app.getHttpServer());
    const ecue = (await http().post("/ues").set("Cookie", cookieDirection).send({ uniteId, nom: "Systèmes", code: `SYSSV-${Date.now()}`, volumeHoraire: 20 }).expect(201)).body;
    const autre = (await http().post("/ues").set("Cookie", cookieDirection).send({ uniteId, nom: "Bases de données", code: `BDDSV-${Date.now()}`, volumeHoraire: 20 }).expect(201)).body;
    const chapitre = (await http().post("/contenus").set("Cookie", cookieDirection).send({ ecueId: ecue.id, titre: "Processus", objectifPedagogique: "x", ordre: 1 }).expect(201)).body;
    expect(chapitre.contenuParentId).toBeNull();
    const section = (
      await http().post("/contenus").set("Cookie", cookieDirection).send({ ecueId: ecue.id, titre: "Ordonnancement", objectifPedagogique: "x", ordre: 1, contenuParentId: chapitre.id }).expect(201)
    ).body;
    expect(section.contenuParentId).toBe(chapitre.id);

    // Parent d'un autre ECUE, parent inconnu, boucle : refusés.
    expect((await http().post("/contenus").set("Cookie", cookieDirection).send({ ecueId: autre.id, titre: "Jointures", objectifPedagogique: "x", ordre: 1, contenuParentId: chapitre.id }).expect(400)).body.code).toBe("INVALIDE");
    await http().post("/contenus").set("Cookie", cookieDirection).send({ ecueId: ecue.id, titre: "Fantôme", objectifPedagogique: "x", ordre: 2, contenuParentId: "cnt_inconnu" }).expect(404);
    expect((await http().patch(`/contenus/${chapitre.id}`).set("Cookie", cookieDirection).send({ contenuParentId: section.id }).expect(400)).body.code).toBe("INVALIDE");

    // La liste range la section sous son chapitre, avec sa profondeur.
    const liste = (await http().get(`/contenus?ecueId=${ecue.id}`).set("Cookie", cookieDirection).expect(200)).body as { id: string; niveau: number }[];
    expect(liste.map((c) => [c.id, c.niveau])).toEqual([
      [chapitre.id, 0],
      [section.id, 1],
    ]);

    // La section remonte au premier niveau ; supprimer un chapitre supprime ses sous-contenus.
    expect((await http().patch(`/contenus/${section.id}`).set("Cookie", cookieDirection).send({ contenuParentId: null }).expect(200)).body.contenuParentId).toBeNull();
    await http().patch(`/contenus/${section.id}`).set("Cookie", cookieDirection).send({ contenuParentId: chapitre.id }).expect(200);
    await http().delete(`/contenus/${chapitre.id}`).set("Cookie", cookieDirection).expect(204);
    expect((await http().get(`/contenus?ecueId=${ecue.id}`).set("Cookie", cookieDirection).expect(200)).body).toEqual([]);
  });

  it("Sous-contenus : un contenu découpé ne se coche pas et n'est traité que lorsque tous ses sous-contenus le sont", async () => {
    const http = () => request(app.getHttpServer());
    // Programme figé (une séance a eu lieu) : le chapitre et ses sections sont posés directement en base.
    const repo = dataSource.getRepository(ContenuNotionnelEntity);
    const chapitre = await repo.save(repo.create({ id: genererId("cnt"), ecueId: ueId, contenuParentId: null, titre: "Adressage", objectifPedagogique: "x", ordre: 2 }));
    const ipv4 = await repo.save(repo.create({ id: genererId("cnt"), ecueId: ueId, contenuParentId: chapitre.id, titre: "Adressage IPv4", objectifPedagogique: "x", ordre: 1 }));
    const ipv6 = await repo.save(repo.create({ id: genererId("cnt"), ecueId: ueId, contenuParentId: chapitre.id, titre: "Adressage IPv6", objectifPedagogique: "x", ordre: 2 }));
    const seances = dataSource.getRepository(SeanceEntity);
    const nouvelle = (date: string) =>
      seances.save(seances.create({ id: genererId("sea"), emploiDuTempsId, date, heureDebut: "08:00", heureFin: "10:00", statut: "effectuee", horodatageCloture: new Date() }));
    const signer = async (seance: { id: string }, contenuIds: string[]) => {
      const fiche = (await http().post(`/seances/${seance.id}/fiche`).set("Cookie", cookieEtudiant).send({ contenuTraite: "", remarques: "", contenuIds }).expect(200)).body;
      await http().post(`/fiches/${fiche.id}/signature`).set("Cookie", cookieEnseignant).send({ traits: traitValide() }).expect(200);
    };

    const s1 = await nouvelle(ajouterJours(dateDuJour(), -3));
    const refus = await http().post(`/seances/${s1.id}/fiche`).set("Cookie", cookieEtudiant).send({ contenuTraite: "", remarques: "", contenuIds: [chapitre.id] }).expect(400);
    expect(refus.body.code).toBe("INVALIDE");

    await signer(s1, [ipv4.id]);
    let p = (await http().get(`/progression?ueId=${ueId}`).set("Cookie", cookieEnseignant).expect(200)).body;
    const etat = (id: string) => p.contenus.find((c: { id: string }) => c.id === id);
    expect(etat(chapitre.id)).toMatchObject({ decoupe: true, traite: false, niveau: 0 });
    expect(etat(ipv4.id)).toMatchObject({ traite: true, niveau: 1, contenuParentId: chapitre.id });
    // Contenus à cocher : Introduction (traitée), IPv4 (traitée), IPv6 (pas encore).
    expect(p.contenusTotal).toBe(3);
    expect(p.contenusTraites).toBe(2);
    expect(p.tauxContenus).toBe(67);

    await signer(await nouvelle(ajouterJours(dateDuJour(), -2)), [ipv6.id]);
    p = (await http().get(`/progression?ueId=${ueId}`).set("Cookie", cookieEnseignant).expect(200)).body;
    expect(etat(chapitre.id)).toMatchObject({ traite: true, statut: "termine" });
    expect(p.tauxContenus).toBe(100);
  });
});
