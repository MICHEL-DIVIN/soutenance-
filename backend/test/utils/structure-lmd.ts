import type { INestApplication } from "@nestjs/common";
import request from "supertest";
import type { DataSource } from "typeorm";

/** Identifiants d'une structure de test (modèle du CFI) : cycle, filière, parcours du cycle, semestres du parcours au
 * niveau voulu, année avec un semestre daté, UE de ce semestre ouverte pour l'année ; `semestreId` est le semestre de
 * l'UE. */
export type StructureLmd = { cycleId: string; filiereId: string; parcoursId: string; niveauId: string; anneeId: string; semestreAnneeId: string; uniteId: string; semestreId: string };

/** Identifiant du semestre `numero` d'un parcours (lu dans le référentiel). */
export async function semestreDuParcours(app: INestApplication, cookie: string, parcoursId: string, numero: number): Promise<string> {
  const ref = (await request(app.getHttpServer()).get("/referentiel").set("Cookie", cookie).expect(200)).body as { semestres: { id: string; numero: number; parcoursId: string | null }[] };
  const s = ref.semestres.find((x) => x.parcoursId === parcoursId && x.numero === numero);
  if (!s) throw new Error(`Le parcours ${parcoursId} n'a pas de semestre S${numero}.`);
  return s.id;
}

/** Numéro d'un semestre écrit à l'ancienne (« sem_S5 » → 5), ou le numéro lui-même. */
export const numeroDe = (semestre: string | number): number => (typeof semestre === "number" ? semestre : Number(semestre.replace(/^sem_S/, "")));

/** Ordre (1 à 5) d'un niveau du catalogue (`niv_L1` → 1, `niv_M2` → 5). */
const ordreDuNiveau = (niveauId: string): number => ["niv_L1", "niv_L2", "niv_L3", "niv_M1", "niv_M2"].indexOf(niveauId) + 1;

/**
 * Prépare, par l'API et avec une session de la division des affaires pédagogiques, le minimum pour programmer un ECUE :
 * un cycle, une filière, un parcours du cycle avec les deux semestres du niveau `niveauId`, une année dont le semestre
 * `semestreId` (« sem_S3 » : son numéro) est daté du `dateDebut` au `dateFin`, et une UE de ce semestre ouverte pour
 * l'année. Les classes se créent ensuite avec `filiereId`, `cycleId`, `parcoursId` et `niveauId`, puis s'ouvrent pour
 * l'année (`POST /classes-annees`, avec la salle) ; les ECUE avec `uniteId`.
 */
export async function creerStructureLmd(
  app: INestApplication,
  cookieDirection: string,
  o: { niveauId: string; semestreId: string; dateDebut: string; dateFin: string; libelleAnnee?: string },
): Promise<StructureLmd> {
  const http = () => request(app.getHttpServer());
  const suffixe = `${Date.now()}${Math.random().toString(36).slice(2, 6)}`.toUpperCase();
  const ordre = ordreDuNiveau(o.niveauId);
  const cycleId = (await http().post("/cycles").set("Cookie", cookieDirection).send({ nom: `Cycle ${suffixe}`, code: `C${suffixe}`, nbAnnees: Math.max(ordre, 1) }).expect(201)).body.id as string;
  const filiereId = (await http().post("/filieres").set("Cookie", cookieDirection).send({ nom: `Filière ${suffixe}`, code: `F${suffixe}` }).expect(201)).body.id as string;
  const parcoursId = (await http().post("/parcours").set("Cookie", cookieDirection).send({ nom: "Génie logiciel", code: `P${suffixe}`, filiereId, cycleId }).expect(201)).body.id as string;
  const numeros = [ordre * 2 - 1, ordre * 2];
  const semestres = new Map<number, string>();
  for (const numero of numeros) {
    semestres.set(numero, (await http().post("/semestres").set("Cookie", cookieDirection).send({ filiereId, cycleId, niveauId: o.niveauId, parcoursId, numero }).expect(201)).body.id as string);
  }
  const semestreId = semestres.get(numeroDe(o.semestreId));
  if (!semestreId) throw new Error(`Le semestre ${o.semestreId} n'est pas un semestre du niveau ${o.niveauId}.`);
  const annee = (
    await http()
      .post("/annees")
      .set("Cookie", cookieDirection)
      .send({ libelle: o.libelleAnnee ?? `Année ${suffixe}`, dateDebut: o.dateDebut, dateFin: o.dateFin, semestres: [{ semestreId, dateDebut: o.dateDebut, dateFin: o.dateFin }] })
      .expect(201)
  ).body as { id: string; semestres: { id: string }[] };
  const uniteId = (await http().post("/unites").set("Cookie", cookieDirection).send({ nom: `UE ${suffixe}`, code: `UE${suffixe}`, parcoursId, semestreId, anneeId: annee.id, nbCredits: 6 }).expect(201))
    .body.id as string;
  return { cycleId, filiereId, parcoursId, niveauId: o.niveauId, anneeId: annee.id, semestreAnneeId: annee.semestres[0].id, uniteId, semestreId };
}

/** Classe du catalogue rattachée à la structure, ouverte pour l'année de la structure dans la salle `salleId`.
 * Renvoie la classe (`classeId`) et sa classe de l'année (`classeAnneeId`). */
export async function creerClasseOuverte(
  app: INestApplication,
  cookieScolarite: string,
  s: StructureLmd,
  o: { nom: string; salleId?: string | null; codeMatricule?: string; niveauId?: string; anneeId?: string },
): Promise<{ classeId: string; classeAnneeId: string }> {
  const http = () => request(app.getHttpServer());
  const classeId = (
    await http()
      .post("/classes")
      .set("Cookie", cookieScolarite)
      .send({ nom: o.nom, filiereId: s.filiereId, cycleId: s.cycleId, parcoursId: s.parcoursId, niveauId: o.niveauId ?? s.niveauId, codeMatricule: o.codeMatricule ?? "LC" })
      .expect(201)
  ).body.id as string;
  const classeAnneeId = (await http().post("/classes-annees").set("Cookie", cookieScolarite).send({ classeId, anneeId: o.anneeId ?? s.anneeId, salleId: o.salleId ?? null }).expect(201)).body
    .id as string;
  return { classeId, classeAnneeId };
}

/** Supprime une structure créée par `creerStructureLmd`, une fois ses ECUE, classes et créneaux supprimés. */
export async function supprimerStructureLmd(ds: DataSource, s: StructureLmd | undefined): Promise<void> {
  if (!s) return;
  await ds.query('DELETE FROM "ues_annees" WHERE "uniteId" IN (SELECT "id" FROM "unites_enseignement" WHERE "filiereId" = $1)', [s.filiereId]);
  await ds.query('DELETE FROM "unites_enseignement" WHERE "filiereId" = $1', [s.filiereId]);
  await ds.query('DELETE FROM "classes_annees" WHERE "anneeId" = $1', [s.anneeId]);
  await ds.query('DELETE FROM "annees_academiques" WHERE "id" = $1', [s.anneeId]);
  await ds.query('DELETE FROM "semestres_annees" WHERE "semestreId" IN (SELECT "id" FROM "semestres" WHERE "filiereId" = $1)', [s.filiereId]);
  await ds.query('DELETE FROM "semestres" WHERE "filiereId" = $1', [s.filiereId]);
  await ds.query('UPDATE "classes" SET "parcoursId" = NULL, "filiereId" = NULL, "cycleId" = NULL WHERE "filiereId" = $1', [s.filiereId]);
  await ds.query('DELETE FROM "parcours" WHERE "filiereId" = $1', [s.filiereId]);
  await ds.query('DELETE FROM "filieres" WHERE "id" = $1', [s.filiereId]);
  await ds.query('DELETE FROM "cycles" WHERE "id" = $1', [s.cycleId]);
}
