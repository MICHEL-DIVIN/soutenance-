import { describe, expect, it } from "vitest";
import { sslPourUrl } from "./ssl.js";

describe("sslPourUrl", () => {
  it("désactive TLS pour un Postgres local (docker-compose.test.yml, CI)", () => {
    expect(sslPourUrl("postgresql://ciras:ciras@localhost:5433/ciras_test")).toBe(false);
    expect(sslPourUrl("postgresql://ciras:ciras@127.0.0.1:5433/ciras_test")).toBe(false);
    expect(sslPourUrl("postgresql://ciras:ciras@postgres-test:5432/ciras_test")).toBe(false);
  });

  it("active TLS pour Supabase (ou tout hôte distant)", () => {
    expect(sslPourUrl("postgresql://u:p@aws-0-eu-central-1.pooler.supabase.com:6543/postgres")).toEqual({
      rejectUnauthorized: false,
    });
  });
});
