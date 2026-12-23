import type { INestApplication } from "@nestjs/common";
import request from "supertest";
import type { DataSource } from "typeorm";

/** Identifiants d'une structure LMD de test : cycle → filière → parcours, année avec un semestre daté, UE. */
export type StructureLmd = { cycleId: string; filiereId: string; parcoursId: string; anneeId: string; semestreAnneeId: string; uniteId: string };

/**
 * Prépare, par l'API et avec une session de la division des affaires pédagogiques, le minimum pour programmer un ECUE :
 * un cycle, une filière, un parcours qui couvre `niveauId`, une année dont le semestre `semestreId` est daté du
 * `dateDebut` au `dateFin`, et une UE de ce parcours à ce semestre. Le catalogue (« niv_L1 »… « niv_M2 »,
 * « sem_S1 »… « sem_S10 ») est rempli par la migration. Les classes se créent ensuite avec `parcoursId` et `niveauId`,
 * les ECUE avec `uniteId`.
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
  const parcoursId = (await http().post("/parcours").set("Cookie", cookieDirection).send({ nom: "Génie logiciel", filiereId, niveauIds: [o.niveauId] }).expect(201)).body.id as string;
  const annee = (
    await http()
      .post("/annees")
      .set("Cookie", cookieDirection)
      .send({ libelle: o.libelleAnnee ?? `Année ${suffixe}`, dateDebut: o.dateDebut, dateFin: o.dateFin, semestres: [{ semestreId: o.semestreId, dateDebut: o.dateDebut, dateFin: o.dateFin }] })
      .expect(201)
  ).body as { id: string; semestres: { id: string }[] };
  const uniteId = (await http().post("/unites").set("Cookie", cookieDirection).send({ nom: `UE ${suffixe}`, code: `UE${suffixe}`, parcoursId, anneeId: annee.id, semestreId: o.semestreId }).expect(201))
    .body.id as string;
  return { cycleId, filiereId, parcoursId, anneeId: annee.id, semestreAnneeId: annee.semestres[0].id, uniteId };
}

/** Supprime une structure créée par `creerStructureLmd`, une fois ses ECUE, classes et créneaux supprimés. */
export async function supprimerStructureLmd(ds: DataSource, s: StructureLmd | undefined): Promise<void> {
  if (!s) return;
  await ds.query('DELETE FROM "unites_enseignement" WHERE "id" = $1', [s.uniteId]);
  await ds.query('DELETE FROM "annees_academiques" WHERE "id" = $1', [s.anneeId]);
  await ds.query('DELETE FROM "parcours" WHERE "id" = $1', [s.parcoursId]);
  await ds.query('DELETE FROM "filieres" WHERE "id" = $1', [s.filiereId]);
  await ds.query('DELETE FROM "cycles" WHERE "id" = $1', [s.cycleId]);
}
