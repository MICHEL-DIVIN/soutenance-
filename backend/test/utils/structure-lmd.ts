import type { INestApplication } from "@nestjs/common";
import request from "supertest";
import type { DataSource } from "typeorm";

/** Identifiants d'une structure LMD de test : cycle → filière → parcours (et ses semestres), année avec un semestre
 * daté, UE ; `semestreId` est le semestre du parcours rattaché à l'UE. */
export type StructureLmd = { cycleId: string; filiereId: string; parcoursId: string; anneeId: string; semestreAnneeId: string; uniteId: string; semestreId: string };

/** Identifiant du semestre `numero` d'un parcours (les semestres appartiennent au parcours). */
export async function semestreDuParcours(app: INestApplication, cookie: string, parcoursId: string, numero: number): Promise<string> {
  const ref = (await request(app.getHttpServer()).get("/referentiel").set("Cookie", cookie).expect(200)).body as { semestres: { id: string; numero: number; parcoursId: string }[] };
  const s = ref.semestres.find((x) => x.parcoursId === parcoursId && x.numero === numero);
  if (!s) throw new Error(`Le parcours ${parcoursId} n'a pas de semestre S${numero}.`);
  return s.id;
}

/** Numéro d'un semestre écrit à l'ancienne (« sem_S5 » → 5), ou le numéro lui-même. */
export const numeroDe = (semestre: string | number): number => (typeof semestre === "number" ? semestre : Number(semestre.replace(/^sem_S/, "")));

/**
 * Prépare, par l'API et avec une session de la division des affaires pédagogiques, le minimum pour programmer un ECUE :
 * un cycle, une filière, un parcours au niveau `niveauId` (il reçoit les deux semestres de ce niveau), une année dont
 * le semestre `semestreId` (« sem_S3 » : son numéro) du parcours est daté du `dateDebut` au `dateFin`, et une UE de ce
 * parcours à ce semestre. Les classes se créent ensuite avec `parcoursId`, `niveauId` et une salle, les ECUE avec
 * `uniteId`.
 */
export async function creerStructureLmd(
  app: INestApplication,
  cookieDirection: string,
  o: { niveauId: string; semestreId: string; dateDebut: string; dateFin: string; libelleAnnee?: string },
): Promise<StructureLmd> {
  const http = () => request(app.getHttpServer());
  const suffixe = `${Date.now()}${Math.random().toString(36).slice(2, 6)}`;
  const cycleId = (await http().post("/cycles").set("Cookie", cookieDirection).send({ nom: `Cycle ${suffixe}` }).expect(201)).body.id as string;
  const filiereId = (await http().post("/filieres").set("Cookie", cookieDirection).send({ nom: `Filière ${suffixe}`, code: `F${suffixe}`, cycleId }).expect(201)).body.id as string;
  const parcours = (await http().post("/parcours").set("Cookie", cookieDirection).send({ nom: "Génie logiciel", filiereId, niveauIds: [o.niveauId] }).expect(201)).body as {
    id: string;
    semestres: { id: string; numero: number }[];
  };
  const semestreId = parcours.semestres.find((s) => s.numero === numeroDe(o.semestreId))!.id;
  const annee = (
    await http()
      .post("/annees")
      .set("Cookie", cookieDirection)
      .send({ libelle: o.libelleAnnee ?? `Année ${suffixe}`, dateDebut: o.dateDebut, dateFin: o.dateFin, semestres: [{ semestreId, dateDebut: o.dateDebut, dateFin: o.dateFin }] })
      .expect(201)
  ).body as { id: string; semestres: { id: string }[] };
  const uniteId = (await http().post("/unites").set("Cookie", cookieDirection).send({ nom: `UE ${suffixe}`, code: `UE${suffixe}`, parcoursId: parcours.id, anneeId: annee.id, semestreIds: [semestreId] }).expect(201))
    .body.id as string;
  return { cycleId, filiereId, parcoursId: parcours.id, anneeId: annee.id, semestreAnneeId: annee.semestres[0].id, uniteId, semestreId };
}

/** Supprime une structure créée par `creerStructureLmd`, une fois ses ECUE, classes et créneaux supprimés. */
export async function supprimerStructureLmd(ds: DataSource, s: StructureLmd | undefined): Promise<void> {
  if (!s) return;
  await ds.query('DELETE FROM "unites_enseignement" WHERE "id" = $1', [s.uniteId]);
  await ds.query('DELETE FROM "annees_academiques" WHERE "id" = $1', [s.anneeId]);
  await ds.query('DELETE FROM "semestres_annees" WHERE "semestreId" IN (SELECT "id" FROM "semestres" WHERE "parcoursId" = $1)', [s.parcoursId]);
  await ds.query('DELETE FROM "semestres" WHERE "parcoursId" = $1', [s.parcoursId]);
  await ds.query('DELETE FROM "parcours" WHERE "id" = $1', [s.parcoursId]);
  await ds.query('DELETE FROM "filieres" WHERE "id" = $1', [s.filiereId]);
  await ds.query('DELETE FROM "cycles" WHERE "id" = $1', [s.cycleId]);
}
