import type { INestApplication } from "@nestjs/common";
import { getDataSourceToken } from "@nestjs/typeorm";
import request from "supertest";
import type { DataSource } from "typeorm";
import { PersonnelAdministratifEntity } from "../../src/identity/entities/personnel-administratif.entity.js";
import { hacherMotDePasse } from "../../src/auth/securite.js";
import { genererId } from "../../src/common/util/id-generator.js";
import { numeroTest } from "./numeros.js";

/**
 * Session web d'un agent de la division de la scolarité et des examens : c'est lui qui crée, modifie et supprime
 * les classes et les salles (RG14). Les tests qui préparent une classe ou une salle passent par ce compte.
 */
export async function connexionScolarite(app: INestApplication): Promise<string> {
  const ds = app.get<DataSource>(getDataSourceToken());
  const agent = ds.manager.create(PersonnelAdministratifEntity, {
    id: genererId("usr"),
    identifiant: `e2e_sco_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    nom: "Test",
    prenom: "Scolarite",
    contact: numeroTest(),
    fonction: "Gestionnaire de scolarité",
    statutCompte: "actif",
    motDePasseHash: await hacherMotDePasse("Azerty12"),
  });
  await ds.manager.save(agent);
  const r = await request(app.getHttpServer()).post("/auth/connexion").send({ identifiant: agent.identifiant, motDePasse: "Azerty12" }).expect(200);
  const c = r.headers["set-cookie"];
  return (Array.isArray(c) ? c[0] : c) as string;
}
