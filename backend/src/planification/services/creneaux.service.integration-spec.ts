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
import { DepartementEntity } from "../entities/departement.entity.js";
import { ClasseEntity } from "../entities/classe.entity.js";
import { UeEntity } from "../entities/ue.entity.js";
import { UniteEnseignementEntity } from "../entities/unite-enseignement.entity.js";
import { ChapitreEntity } from "../entities/chapitre.entity.js";
import { SalleEntity } from "../entities/salle.entity.js";
import { AnneeAcademiqueEntity } from "../entities/annee-academique.entity.js";
import { SemestreEntity } from "../entities/semestre.entity.js";
import { EmploiDuTempsEntity } from "../entities/emploi-du-temps.entity.js";
import { SeanceEntity } from "../entities/seance.entity.js";
import { InscriptionEntity } from "../../dossier/entities/inscription.entity.js";
import { genererId } from "../../common/util/id-generator.js";

/**
 * Contre un vrai Postgres (docker-compose.test.yml). Preuve que le verrou consultatif Postgres pris dans
 * `CreneauxService.creer` (sur `semestreId|jour`) sérialise réellement les créations concurrentes : sans lui,
 * N créations simultanées d'un créneau chevauchant le MÊME enseignant pourraient toutes lire « pas de conflit »
 * avant qu'aucune n'ait committé.
 */
describe("CreneauxService - concurrence réelle", () => {
  let dataSource: DataSource;
  let service: CreneauxService;
  let departementId: string;
  let classeId: string;
  let ueId: string;
  let semestreId: string;
  let anneeId: string;
  let enseignantId: string;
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
        DepartementEntity,
        ClasseEntity,
        UeEntity,
        UniteEnseignementEntity,
        ChapitreEntity,
        SalleEntity,
        AnneeAcademiqueEntity,
        SemestreEntity,
        EmploiDuTempsEntity,
        SeanceEntity,
        InscriptionEntity,
      ],
    });
    await dataSource.initialize();
    service = new CreneauxService(dataSource.getRepository(EmploiDuTempsEntity), dataSource.getRepository(AnneeAcademiqueEntity), dataSource.getRepository(InscriptionEntity), dataSource);

    const departements = dataSource.getRepository(DepartementEntity);
    const departement = await departements.save(departements.create({ id: genererId("dep"), nom: "Test", code: `INT-${Date.now()}` }));
    departementId = departement.id;

    const classes = dataSource.getRepository(ClasseEntity);
    const classe = await classes.save(classes.create({ id: genererId("cls"), nom: "L3", filiere: "GL", niveau: "L3", departementId }));
    classeId = classe.id;

    const ues = dataSource.getRepository(UeEntity);
    const ue = await ues.save(ues.create({ id: genererId("ue"), nom: "Test", code: `INT-${Date.now()}`, volumeHoraire: 20, departementId, titulaireId: null }));
    ueId = ue.id;

    const annees = dataSource.getRepository(AnneeAcademiqueEntity);
    const annee = await annees.save(annees.create({ id: genererId("ann"), libelle: "Test", dateDebut: "2025-09-01", dateFin: "2026-07-31" }));
    anneeId = annee.id;

    const semestres = dataSource.getRepository(SemestreEntity);
    const semestre = await semestres.save(semestres.create({ id: genererId("sem"), anneeId: annee.id, libelle: "Test", cycle: "licence", ordre: 1, dateDebut: "2025-09-01", dateFin: "2025-12-31" }));
    semestreId = semestre.id;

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

    const salles = dataSource.getRepository(SalleEntity);
    for (let i = 0; i < 20; i++) {
      const salle = await salles.save(salles.create({ id: genererId("sal"), nom: `Salle${i}`, capacite: 30, batiment: "A" }));
      idsSalles.push(salle.id);
    }
  });

  afterAll(async () => {
    // `idsSalles` (ou les id ci-dessous) peuvent rester vides si `beforeAll` a échoué avant de les remplir -
    // `.delete([])`/`.delete({ id: undefined })` lève "Empty criteria(s)" chez TypeORM, ce qui masquerait
    // l'erreur d'origine derrière une seconde erreur de nettoyage sans rapport.
    await dataSource.query('DELETE FROM "emplois_du_temps"');
    if (idsSalles.length > 0) await dataSource.getRepository(SalleEntity).delete(idsSalles);
    if (ueId) await dataSource.getRepository(UeEntity).delete({ id: ueId });
    if (classeId) await dataSource.getRepository(ClasseEntity).delete({ id: classeId });
    if (semestreId) await dataSource.getRepository(SemestreEntity).delete({ id: semestreId });
    if (anneeId) await dataSource.getRepository(AnneeAcademiqueEntity).delete({ id: anneeId });
    if (departementId) await dataSource.getRepository(DepartementEntity).delete({ id: departementId });
    if (enseignantId) await dataSource.getRepository(UtilisateurEntity).delete({ id: enseignantId });
    await dataSource.destroy();
  });

  it("n'accepte qu'un seul créneau parmi N créations concurrentes qui chevauchent le même enseignant", async () => {
    const N = 10;
    const resultats = await Promise.allSettled(
      Array.from({ length: N }, (_, i) =>
        service.creer({
          jour: "lundi",
          heureDebut: "08:00",
          heureFin: "10:00",
          ueId,
          enseignantId,
          classeId,
          salleId: idsSalles[i], // salles différentes : seul l'enseignant est en conflit ici
          semestreId,
        }),
      ),
    );

    const reussis = resultats.filter((r) => r.status === "fulfilled");
    const echecs = resultats.filter((r) => r.status === "rejected");
    expect(reussis.length).toBe(1);
    expect(echecs.length).toBe(N - 1);
  });
});
