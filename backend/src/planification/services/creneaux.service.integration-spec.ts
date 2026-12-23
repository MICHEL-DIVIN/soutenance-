import "dotenv/config";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { DataSource } from "typeorm";
import { CreneauxService } from "./creneaux.service.js";
import { sslPourUrl } from "../../database/ssl.js";
import { UtilisateurEntity } from "../../identity/entities/utilisateur.entity.js";
import { EnseignantEntity } from "../../identity/entities/enseignant.entity.js";
import { EtudiantEntity } from "../../identity/entities/etudiant.entity.js";
import { PersonnelAdministratifEntity } from "../../identity/entities/personnel-administratif.entity.js";
import { ParentEntity } from "../../identity/entities/parent.entity.js";
import { CycleEntity } from "../entities/cycle.entity.js";
import { FiliereEntity } from "../entities/filiere.entity.js";
import { ParcoursEntity } from "../entities/parcours.entity.js";
import { ClasseAnneeEntity } from "../entities/classe-annee.entity.js";
import { UeAnneeEntity } from "../entities/ue-annee.entity.js";
import { NiveauEntity } from "../entities/niveau.entity.js";
import { SemestreEntity } from "../entities/semestre.entity.js";
import { SemestreAnneeEntity } from "../entities/semestre-annee.entity.js";
import { ClasseEntity } from "../entities/classe.entity.js";
import { UeEntity } from "../entities/ue.entity.js";
import { UniteEnseignementEntity } from "../entities/unite-enseignement.entity.js";
import { SalleEntity } from "../entities/salle.entity.js";
import { AnneeAcademiqueEntity } from "../entities/annee-academique.entity.js";
import { EmploiDuTempsEntity } from "../entities/emploi-du-temps.entity.js";
import { SeanceEntity } from "../entities/seance.entity.js";
import { InscriptionEntity } from "../../dossier/entities/inscription.entity.js";
import { genererId } from "../../common/util/id-generator.js";

/**
 * Contre un vrai Postgres (docker-compose.test.yml, catalogue des niveaux et semestres rempli par la migration).
 * Preuve que le verrou consultatif Postgres pris dans `CreneauxService.creer` (sur `année|jour`) sérialise réellement
 * les créations concurrentes : sans lui, N créations simultanées d'un créneau chevauchant le MÊME enseignant
 * pourraient toutes lire « pas de conflit » avant qu'aucune n'ait committé.
 */
describe("CreneauxService - concurrence réelle", () => {
  let dataSource: DataSource;
  let service: CreneauxService;
  let cycleId: string;
  let filiereId: string;
  let parcoursId: string;
  let classeId: string;
  let classeAnneeId: string;
  let uniteId: string;
  let ueId: string;
  let anneeId: string;
  let enseignantId: string;
  let semestreId: string;
  const idsSalles: string[] = [];

  beforeAll(async () => {
    const url = process.env.DATABASE_URL;
    if (!url) throw new Error("DATABASE_URL manquant : lancez ce test avec docker-compose.test.yml (voir README).");
    dataSource = new DataSource({
      type: "postgres",
      url,
      ssl: sslPourUrl(url),
      synchronize: false,
      entities: [
        UtilisateurEntity,
        EnseignantEntity,
        EtudiantEntity,
        PersonnelAdministratifEntity,
        ParentEntity,
        CycleEntity,
        FiliereEntity,
        ParcoursEntity,
        ClasseAnneeEntity,
        UeAnneeEntity,
        NiveauEntity,
        SemestreEntity,
        SemestreAnneeEntity,
        ClasseEntity,
        UeEntity,
        UniteEnseignementEntity,
        SalleEntity,
        AnneeAcademiqueEntity,
        EmploiDuTempsEntity,
        SeanceEntity,
        InscriptionEntity,
      ],
    });
    await dataSource.initialize();
    service = new CreneauxService(
      dataSource.getRepository(EmploiDuTempsEntity),
      dataSource.getRepository(SemestreAnneeEntity),
      dataSource,
    );
    const suffixe = Date.now();

    const code = String(suffixe).slice(-6);
    const cycle = await dataSource.getRepository(CycleEntity).save({ id: genererId("cyc"), nom: `Cycle INT ${suffixe}`, code: `C${code}`, nbAnnees: 3, commentaire: null, actif: true });
    cycleId = cycle.id;
    const filiere = await dataSource.getRepository(FiliereEntity).save({ id: genererId("fil"), nom: `Filière INT ${suffixe}`, code: `INT${suffixe}`, commentaire: null, actif: true });
    filiereId = filiere.id;
    const parcours = await dataSource
      .getRepository(ParcoursEntity)
      .save({ id: genererId("par"), nom: "Génie logiciel", code: `P${code}`, troncCommun: false, commentaire: null, actif: true, filiereId, cycleId });
    parcoursId = parcours.id;
    const semestre = await dataSource.getRepository(SemestreEntity).save({
      id: genererId("sem"),
      code: `P${code}-S5`,
      libelle: "Semestre 5",
      numero: 5,
      type: "impair" as const,
      actif: true,
      filiereId,
      cycleId,
      niveauId: "niv_L3",
      parcoursId,
    });
    semestreId = semestre.id;

    const annees = dataSource.getRepository(AnneeAcademiqueEntity);
    const annee = await annees.save(annees.create({ id: genererId("ann"), libelle: `Test ${suffixe}`, dateDebut: "2025-09-01", dateFin: "2026-07-31", enCours: false, reconductible: false }));
    anneeId = annee.id;
    await dataSource.getRepository(SemestreAnneeEntity).save({ id: genererId("sma"), anneeId, semestreId, dateDebut: "2025-09-01", dateFin: "2025-12-31", ouvert: true });

    const salles = dataSource.getRepository(SalleEntity);
    const salle = await salles.save(salles.create({ id: genererId("sal"), code: `S${code}`, nom: `Salle INT ${suffixe}`, capacite: 30, commentaire: null, actif: true }));
    idsSalles.push(salle.id);

    const classe = await dataSource.getRepository(ClasseEntity).save({
      id: genererId("cls"),
      nom: `L3 INT ${suffixe}`,
      commentaire: null,
      actif: true,
      libelleNiveau: "Licence 3",
      libelleFiliere: filiere.nom,
      libelleCycle: cycle.nom,
      libelleParcours: parcours.nom,
      codeMatricule: null,
      filiereId,
      cycleId,
      parcoursId,
      niveauId: "niv_L3",
    });
    classeId = classe.id;
    const classeAnnee = await dataSource
      .getRepository(ClasseAnneeEntity)
      .save({ id: genererId("cla"), libelle: classe.nom, effectifMax: 30, actif: true, itinerante: false, classeId, anneeId, salleId: salle.id });
    classeAnneeId = classeAnnee.id;

    const unite = await dataSource.getRepository(UniteEnseignementEntity).save({
      id: genererId("uni"),
      nom: "Test",
      code: `INT-${suffixe}`,
      nbCredits: 4,
      creditsDisponibles: 4,
      commentaire: null,
      actif: true,
      filiereId,
      cycleId,
      niveauId: "niv_L3",
      semestreId,
      parcoursId,
    });
    uniteId = unite.id;
    await dataSource.getRepository(UeAnneeEntity).save({ id: genererId("uea"), uniteId, anneeId, nbCredits: 4, creditsDisponibles: 4, reconduite: false, ajustements: null });
    const ue = await dataSource
      .getRepository(UeEntity)
      .save({ id: genererId("ue"), nom: "Test", code: `INT-${suffixe}`, volumeHoraire: 20, nbCredits: 0, commentaire: null, actif: true, coef: 1, notePlancher: null, uniteId, titulaireId: null });
    ueId = ue.id;

    const utilisateurs = dataSource.getRepository(UtilisateurEntity);
    const enseignant = await utilisateurs.manager.save(
      utilisateurs.manager.create(EnseignantEntity, {
        id: genererId("usr"),
        identifiant: `int_ens_${Date.now()}`,
        nom: "Test",
        prenom: "Enseignant",
        contact: "+242060000000",
        matricule: `INT-${Date.now()}`,
        specialite: "Info",
        statutCompte: "actif",
      }),
    );
    enseignantId = enseignant.id;
  });

  afterAll(async () => {
    // Les id ci-dessous peuvent rester vides si `beforeAll` a échoué avant de les remplir - `.delete([])`/
    // `.delete({ id: undefined })` lève "Empty criteria(s)" chez TypeORM, ce qui masquerait l'erreur d'origine.
    await dataSource.query('DELETE FROM "emplois_du_temps"');
    if (ueId) await dataSource.getRepository(UeEntity).delete({ id: ueId });
    if (uniteId) await dataSource.getRepository(UeAnneeEntity).delete({ uniteId });
    if (uniteId) await dataSource.getRepository(UniteEnseignementEntity).delete({ id: uniteId });
    if (classeAnneeId) await dataSource.getRepository(ClasseAnneeEntity).delete({ id: classeAnneeId });
    if (classeId) await dataSource.getRepository(ClasseEntity).delete({ id: classeId });
    if (idsSalles.length > 0) await dataSource.getRepository(SalleEntity).delete(idsSalles);
    if (anneeId) await dataSource.getRepository(AnneeAcademiqueEntity).delete({ id: anneeId });
    if (semestreId) await dataSource.getRepository(SemestreEntity).delete({ id: semestreId });
    if (parcoursId) await dataSource.getRepository(ParcoursEntity).delete({ id: parcoursId });
    if (filiereId) await dataSource.getRepository(FiliereEntity).delete({ id: filiereId });
    if (cycleId) await dataSource.getRepository(CycleEntity).delete({ id: cycleId });
    if (enseignantId) await dataSource.getRepository(UtilisateurEntity).delete({ id: enseignantId });
    await dataSource.destroy();
  });

  it("n'accepte qu'un seul créneau parmi N créations concurrentes qui chevauchent le même enseignant", async () => {
    const N = 10;
    const resultats = await Promise.allSettled(
      Array.from({ length: N }, () =>
        service.creer({
          jour: "lundi",
          heureDebut: "08:00",
          heureFin: "10:00",
          ueId,
          enseignantId,
          classeAnneeId,
        }),
      ),
    );

    const reussis = resultats.filter((r) => r.status === "fulfilled");
    const echecs = resultats.filter((r) => r.status === "rejected");
    expect(reussis.length).toBe(1);
    expect(echecs.length).toBe(N - 1);
  });
});
