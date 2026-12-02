import { describe, expect, it } from "vitest";
import { avertissementTls, sslPourUrl } from "./ssl.js";

const SUPABASE = "postgresql://u:p@aws-0-eu-central-1.pooler.supabase.com:6543/postgres";
const PEM = "-----BEGIN CERTIFICATE-----\nMIIDxTCCAq2gAwIBAgIBADANBg\n-----END CERTIFICATE-----";

describe("sslPourUrl", () => {
  it("désactive TLS pour un Postgres local (docker-compose.test.yml, CI)", () => {
    expect(sslPourUrl("postgresql://ciras:ciras@localhost:5433/ciras_test", PEM)).toBe(false);
    expect(sslPourUrl("postgresql://ciras:ciras@127.0.0.1:5433/ciras_test", undefined)).toBe(false);
    expect(sslPourUrl("postgresql://ciras:ciras@postgres-test:5432/ciras_test", undefined)).toBe(false);
  });

  it("vérifie le certificat de Supabase quand son autorité est fournie (CIRAS_DB_CA_CERT)", () => {
    expect(sslPourUrl(SUPABASE, PEM)).toEqual({ rejectUnauthorized: true, ca: PEM });
  });

  it("accepte un PEM stocké sur une seule ligne, avec des « \\n » littéraux", () => {
    const surUneLigne = PEM.replace(/\n/g, "\\n");
    expect(sslPourUrl(SUPABASE, surUneLigne)).toEqual({ rejectUnauthorized: true, ca: PEM });
  });

  it("reste chiffré sans vérification quand l'autorité n'est pas fournie (compatibilité)", () => {
    expect(sslPourUrl(SUPABASE, undefined)).toEqual({ rejectUnauthorized: false });
    expect(sslPourUrl(SUPABASE, "   ")).toEqual({ rejectUnauthorized: false });
  });
});

describe("avertissementTls", () => {
  it("avertit seulement pour une base distante jointe sans vérification", () => {
    expect(avertissementTls(SUPABASE, undefined)).toMatch(/CIRAS_DB_CA_CERT/);
    expect(avertissementTls(SUPABASE, PEM)).toBeNull();
    expect(avertissementTls("postgresql://ciras:ciras@localhost:5433/ciras_test", undefined)).toBeNull();
  });
});
