import type { INestApplication } from "@nestjs/common";
import request from "supertest";

/**
 * Prépare, par l'API, la maquette minimale dont un test de séances a besoin (modèle du CFI) : catalogue (cycle,
 * filière, parcours du cycle, semestre du parcours au niveau voulu, salle, classe, UE de ce semestre, ECUE), puis
 * l'année : année académique avec le semestre daté (`semestres_annees`), UE ouverte pour l'année (`ues_annees`) et
 * classe de l'année dans la salle (`classes_annees`). Les niveaux (`niv_L1`…`niv_M2`) viennent de la migration.
 *
 * `semestreAnneeId` est l'identifiant à publier (POST /semestres-annees/:id/publication) et à passer en filtre
 * `semestreId` de GET /seances.
 */
export type Maquette = {
  cycleId: string;
  filiereId: string;
  parcoursId: string;
  classeId: string;
  /** Classe de l'année (`classes_annees.id`) : celle des inscriptions, des créneaux et du bureau. */
  classeAnneeId: string;
  /** Salle attitrée de la classe pour l'année (créée par la maquette). */
  salleId: string;
  /** Semestre du catalogue (`semestres.id`) de l'UE. */
  semestreId: string;
  anneeId: string;
  semestreAnneeId: string;
  uniteId: string;
  ueId: string;
  /** Faux quand la maquette s'est greffée sur l'année courante existante (jamais supprimée par le nettoyage). */
  anneeCreee: boolean;
  /** Faux quand le semestre existait déjà dans cette année (ses dates sont alors celles de la base). */
  semestreAnneeCree: boolean;
};

export type OptionsMaquette = {
  /** Cookie de la division des affaires pédagogiques (rôle direction). */
  direction: string;
  /** Cookie de la division de la scolarité (rôle scolarite) : elle crée les salles et les classes. */
  scolarite: string;
  /** Suffixe qui rend les noms et codes uniques dans la base de test. */
  suffixe: string;
  niveau: "L1" | "L2" | "L3" | "M1" | "M2";
  /** Numéro du semestre (1 à 10) : doit appartenir au niveau (S5 ou S6 pour L3…). */
  numeroSemestre: number;
  dateDebut: string;
  dateFin: string;
  /** Bornes de l'année académique (par défaut celles du semestre). */
  anneeDebut?: string;
  anneeFin?: string;
  /** Année existante à réutiliser (deux années ne se chevauchent jamais) : le semestre y est ajouté s'il manque. */
  anneeExistanteId?: string | null;
  /** Autres niveaux pour lesquels créer aussi les deux semestres du parcours (en plus de `niveau`). */
  autresNiveaux?: ("L1" | "L2" | "L3" | "M1" | "M2")[];
  nomClasse?: string;
  nomEcue?: string;
  volumeHoraire?: number;
  titulaireId?: string;
};

export async function creerMaquette(app: INestApplication, o: OptionsMaquette): Promise<Maquette> {
  const http = () => request(app.getHttpServer());
  const x = o.suffixe;
  const niveauId = `niv_${o.niveau}`;
  const cycle = o.niveau.startsWith("M") ? "Master" : "Licence";

  const code = x.replace(/[^A-Za-z0-9]/g, "").toUpperCase();
  const cycleId = (await http().post("/cycles").set("Cookie", o.direction).send({ nom: `${cycle} ${x}`, code: `CY${code}`, nbAnnees: cycle === "Master" ? 2 : 3 }).expect(201)).body.id as string;
  const filiereId = (await http().post("/filieres").set("Cookie", o.direction).send({ nom: `Informatique ${x}`, code: `INFO-${x}` }).expect(201)).body.id as string;
  const parcoursId = (await http().post("/parcours").set("Cookie", o.direction).send({ nom: `Génie logiciel ${x}`, code: `GL${code}`, troncCommun: false, filiereId, cycleId }).expect(201)).body
    .id as string;
  // Les deux semestres de chaque niveau du parcours (S5 et S6 pour la Licence 3…).
  const semestres = new Map<number, string>();
  for (const n of [o.niveau, ...(o.autresNiveaux ?? [])]) {
    const ordre = ["L1", "L2", "L3", "M1", "M2"].indexOf(n) + 1;
    for (const numero of [ordre * 2 - 1, ordre * 2]) {
      const id = (await http().post("/semestres").set("Cookie", o.direction).send({ filiereId, cycleId, niveauId: `niv_${n}`, parcoursId, numero }).expect(201)).body.id as string;
      semestres.set(numero, id);
    }
  }
  const semestreId = semestres.get(o.numeroSemestre);
  if (!semestreId) throw new Error(`Le parcours n'a pas de semestre S${o.numeroSemestre}.`);
  const salleId = (await http().post("/salles").set("Cookie", o.scolarite).send({ code: `M${code}`, nom: `Salle maquette ${x}`, capacite: 40 }).expect(201)).body.id as string;
  const classeId = (
    await http()
      .post("/classes")
      .set("Cookie", o.scolarite)
      .send({ nom: o.nomClasse ?? `${o.niveau} GL ${x}`, codeMatricule: "LC", filiereId, cycleId, parcoursId, niveauId })
      .expect(201)
  ).body.id as string;

  const anneeCreee = !o.anneeExistanteId;
  let semestreAnneeCree = true;
  let anneeId: string;
  if (o.anneeExistanteId) {
    anneeId = o.anneeExistanteId;
    const ajout = await http().post(`/annees/${anneeId}/semestres`).set("Cookie", o.direction).send({ semestreId, dateDebut: o.dateDebut, dateFin: o.dateFin });
    if (ajout.status === 409) semestreAnneeCree = false;
    else if (ajout.status !== 201) throw new Error(`Ajout du semestre ${semestreId} refusé (${ajout.status}).`);
  } else {
    anneeId = (
      await http()
        .post("/annees")
        .set("Cookie", o.direction)
        .send({ libelle: `Année ${x}`, dateDebut: o.anneeDebut ?? o.dateDebut, dateFin: o.anneeFin ?? o.dateFin, semestres: [{ semestreId, dateDebut: o.dateDebut, dateFin: o.dateFin }] })
        .expect(201)
    ).body.id as string;
  }
  // Le semestre de l'année se lit dans le référentiel (contrat commun : annees[].semestres[].id = semestres_annees.id).
  const referentiel = (await http().get("/referentiel").set("Cookie", o.direction).expect(200)).body as {
    annees: { id: string; semestres: { id: string; semestreId: string }[] }[];
  };
  const semestreAnneeId = referentiel.annees.find((a) => a.id === anneeId)?.semestres.find((s) => s.semestreId === semestreId)?.id;
  if (!semestreAnneeId) throw new Error(`Semestre ${semestreId} introuvable dans l'année ${anneeId}.`);

  // L'UE du catalogue, ouverte pour l'année (`anneeId` crée sa ligne `ues_annees`).
  const uniteId = (await http().post("/unites").set("Cookie", o.direction).send({ parcoursId, anneeId, semestreId, code: `UE-${x}`, nom: `UE ${x}`, nbCredits: 6 }).expect(201)).body.id as string;
  const classeAnneeId = (await http().post("/classes-annees").set("Cookie", o.scolarite).send({ classeId, anneeId, salleId }).expect(201)).body.id as string;
  const ueId = (
    await http()
      .post("/ues")
      .set("Cookie", o.direction)
      .send({ uniteId, code: `EC-${x}`, nom: o.nomEcue ?? `ECUE ${x}`, volumeHoraire: o.volumeHoraire ?? 40, ...(o.titulaireId ? { titulaireId: o.titulaireId } : {}) })
      .expect(201)
  ).body.id as string;

  return { cycleId, filiereId, parcoursId, classeId, classeAnneeId, salleId, semestreId, anneeId, semestreAnneeId, uniteId, ueId, anneeCreee, semestreAnneeCree };
}

/** Requête SQL brute (DataSource.query) : nettoyage direct en base, les suppressions par l'API étant bloquées par
 * les contraintes RESTRICT en cascade. */
type Requete = (sql: string, params?: unknown[]) => Promise<unknown>;

/** Supprime les maquettes et tout ce qui en dépend (séances, présences, fiches, créneaux, inscriptions, bureaux…),
 * de la feuille vers la racine. */
export async function supprimerMaquettes(q: Requete, maquettes: Maquette[]): Promise<void> {
  if (maquettes.length === 0) return;
  const classes = maquettes.map((m) => m.classeId);
  const ues = maquettes.map((m) => m.ueId);
  const annees = maquettes.filter((m) => m.anneeCreee).map((m) => m.anneeId);
  const classesAnnees = `SELECT "id" FROM "classes_annees" WHERE "classeId" = ANY($1)`;
  const creneaux = `SELECT "id" FROM "emplois_du_temps" WHERE "classeAnneeId" IN (${classesAnnees}) OR "ueId" = ANY($2)`;
  const seances = `SELECT "id" FROM "seances" WHERE "emploiDuTempsId" IN (${creneaux})`;
  await q(`DELETE FROM "pieces_justificatif" WHERE "presenceId" IN (SELECT "id" FROM "presences" WHERE "seanceId" IN (${seances}))`, [classes, ues]);
  await q(`DELETE FROM "presences" WHERE "seanceId" IN (${seances})`, [classes, ues]);
  await q(`DELETE FROM "fiches_de_cours" WHERE "seanceId" IN (${seances})`, [classes, ues]);
  await q(`DELETE FROM "seances" WHERE "emploiDuTempsId" IN (${creneaux})`, [classes, ues]);
  await q(`DELETE FROM "emplois_du_temps" WHERE "classeAnneeId" IN (${classesAnnees}) OR "ueId" = ANY($2)`, [classes, ues]);
  await q(`DELETE FROM "bureaux_de_classe" WHERE "classeAnneeId" IN (${classesAnnees})`, [classes]);
  await q(`DELETE FROM "inscriptions" WHERE "classeAnneeId" IN (${classesAnnees})`, [classes]);
  await q(`DELETE FROM "classes_annees" WHERE "classeId" = ANY($1)`, [classes]);
  await q(`DELETE FROM "contenus_notionnels" WHERE "ecueId" = ANY($1)`, [ues]);
  await q(`DELETE FROM "ues" WHERE "id" = ANY($1)`, [ues]);
  await q(`DELETE FROM "ues_annees" WHERE "uniteId" = ANY($1)`, [maquettes.map((m) => m.uniteId)]);
  await q(`DELETE FROM "unites_enseignement" WHERE "id" = ANY($1)`, [maquettes.map((m) => m.uniteId)]);
  await q(`DELETE FROM "classes" WHERE "id" = ANY($1)`, [classes]);
  await q(`DELETE FROM "salles" WHERE "id" = ANY($1)`, [maquettes.map((m) => m.salleId)]);
  // Les semestres appartiennent au parcours de la maquette : toutes leurs dates partent avec eux, même celles
  // qu'un test a ajoutées dans une année qu'il n'a pas créée.
  await q(`DELETE FROM "semestres_annees" WHERE "anneeId" = ANY($1) OR "semestreId" IN (SELECT "id" FROM "semestres" WHERE "parcoursId" = ANY($2))`, [annees, maquettes.map((m) => m.parcoursId)]);
  await q(`DELETE FROM "annees_academiques" WHERE "id" = ANY($1)`, [annees]);
  await q(`DELETE FROM "semestres" WHERE "parcoursId" = ANY($1)`, [maquettes.map((m) => m.parcoursId)]);
  await q(`DELETE FROM "parcours" WHERE "id" = ANY($1)`, [maquettes.map((m) => m.parcoursId)]);
  await q(`DELETE FROM "filieres" WHERE "id" = ANY($1)`, [maquettes.map((m) => m.filiereId)]);
  await q(`DELETE FROM "cycles" WHERE "id" = ANY($1)`, [maquettes.map((m) => m.cycleId)]);
}
