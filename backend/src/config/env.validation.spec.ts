import { describe, expect, it } from "vitest";
import { validate } from "./env.validation.js";

const base = {
  DATABASE_URL: "postgresql://user:pass@aws-0-eu-central-1.pooler.supabase.com:6543/postgres?pgbouncer=true",
  DIRECT_URL: "postgresql://user:pass@aws-0-eu-central-1.pooler.supabase.com:5432/postgres",
  CIRAS_CLE_CHIFFREMENT: "r0lDxvr-nez6GydVGW9xiqV9PVSPtu7-fcFsbqNQH3I",
};

describe("validate (env.validation)", () => {
  it("accepte une configuration minimale valide et applique les valeurs par défaut", () => {
    const env = validate({ ...base });
    expect(env.PORT).toBe(3001);
    expect(env.NODE_ENV).toBe("development");
    expect(env.CIRAS_CAMPUS_RAYON).toBe(300);
    expect(env.CIRAS_GEOFENCE).toBe("on");
  });

  it("refuse un démarrage sans DATABASE_URL", () => {
    expect(() => validate({ DIRECT_URL: base.DIRECT_URL })).toThrow(/DATABASE_URL/);
  });

  it("refuse un démarrage sans DIRECT_URL", () => {
    expect(() => validate({ DATABASE_URL: base.DATABASE_URL })).toThrow(/DIRECT_URL/);
  });

  it("refuse CIRAS_SMS_FOURNISSEUR sans les identifiants associés", () => {
    expect(() => validate({ ...base, CIRAS_SMS_FOURNISSEUR: "twilio" })).toThrow();
  });

  it("refuse Twilio sans expéditeur", () => {
    expect(() =>
      validate({ ...base, CIRAS_SMS_FOURNISSEUR: "twilio", CIRAS_SMS_COMPTE: "AC123", CIRAS_SMS_SECRET: "secret" }),
    ).toThrow(/EXPEDITEUR/);
  });

  it("accepte Twilio complet", () => {
    const env = validate({
      ...base,
      CIRAS_SMS_FOURNISSEUR: "twilio",
      CIRAS_SMS_COMPTE: "AC123",
      CIRAS_SMS_SECRET: "secret",
      CIRAS_SMS_EXPEDITEUR: "+15551234567",
    });
    expect(env.CIRAS_SMS_FOURNISSEUR).toBe("twilio");
  });

  it("accepte D7 avec le seul jeton, sans compte ni expéditeur", () => {
    const env = validate({ ...base, CIRAS_SMS_FOURNISSEUR: "d7", CIRAS_SMS_SECRET: "jeton" });
    expect(env.CIRAS_SMS_FOURNISSEUR).toBe("d7");
  });

  it("refuse D7 sans jeton", () => {
    expect(() => validate({ ...base, CIRAS_SMS_FOURNISSEUR: "d7" })).toThrow();
  });

  it("accepte Gesflow avec la seule clé API, sans compte ni expéditeur", () => {
    const env = validate({ ...base, CIRAS_SMS_FOURNISSEUR: "gesflow", CIRAS_SMS_SECRET: "12|cle-test" });
    expect(env.CIRAS_SMS_FOURNISSEUR).toBe("gesflow");
  });

  it("refuse Gesflow sans clé API", () => {
    expect(() => validate({ ...base, CIRAS_SMS_FOURNISSEUR: "gesflow" })).toThrow();
  });

  it("refuse une latitude de campus sans longitude", () => {
    expect(() => validate({ ...base, CIRAS_CAMPUS_LAT: "4.26" })).toThrow(/CIRAS_CAMPUS_LAT/);
  });

  it("accepte latitude et longitude ensemble", () => {
    const env = validate({ ...base, CIRAS_CAMPUS_LAT: "4.26", CIRAS_CAMPUS_LNG: "15.28" });
    expect(env.CIRAS_CAMPUS_LAT).toBeCloseTo(4.26);
    expect(env.CIRAS_CAMPUS_LNG).toBeCloseTo(15.28);
  });

  it("refuse un démarrage sans CIRAS_CLE_CHIFFREMENT", () => {
    expect(() => validate({ DATABASE_URL: base.DATABASE_URL, DIRECT_URL: base.DIRECT_URL })).toThrow(/CIRAS_CLE_CHIFFREMENT/);
  });

  it("refuse une clé de chiffrement qui n'a pas exactement 32 octets", () => {
    expect(() => validate({ ...base, CIRAS_CLE_CHIFFREMENT: "trop-courte" })).toThrow(/CIRAS_CLE_CHIFFREMENT/);
  });
});
