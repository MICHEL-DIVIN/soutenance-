import { INestApplication } from "@nestjs/common";
import request from "supertest";
import { creerAppDeTest } from "./utils/creer-app.js";

describe("HealthController (e2e)", () => {
  let app: INestApplication;

  beforeAll(async () => {
    app = await creerAppDeTest();
  });

  afterAll(async () => {
    await app.close();
  });

  it("GET /health répond ok avec la base connectée", async () => {
    const reponse = await request(app.getHttpServer()).get("/health").expect(200);
    expect(reponse.body).toEqual({ statut: "ok", base: "connectee" });
  });
});
