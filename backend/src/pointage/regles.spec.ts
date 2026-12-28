import { describe, expect, it } from "vitest";
import {
  analyserQRSigne,
  combinerDateHeure,
  construireQRSigne,
  redactionFicheOuverte,
  dansFenetreDemarrage,
  dansFenetreSaisieManuelle,
  DELAI_JUSTIFICATIF_MS,
  decisionGeofence,
  distanceMetres,
  etatJustificatif,
  limiteJustificatif,
  DUREE_VALIDITE_QR_MS,
  GRACE_HORLOGE_HORS_LIGNE_MS,
  instantDeTranche,
  qrRecentA,
  qrSigneDansLaFenetre,
  TOLERANCE_QR_AVANCE_TRANCHES,
  TOLERANCE_QR_RETARD_TRANCHES,
  trancheTemporelle,
} from "./regles.js";

describe("combinerDateHeure", () => {
  it("construit une date locale à partir de date + heure", () => {
    const d = combinerDateHeure("2026-09-22", "08:30");
    expect(d.getFullYear()).toBe(2026);
    expect(d.getMonth()).toBe(8);
    expect(d.getDate()).toBe(22);
    expect(d.getHours()).toBe(8);
    expect(d.getMinutes()).toBe(30);
  });
});

describe("dansFenetreDemarrage", () => {
  const seance = { date: "2026-09-22", heureDebut: "08:00", heureFin: "10:00" };

  it("refuse plus de 30 minutes avant le début", () => {
    expect(dansFenetreDemarrage(seance, combinerDateHeure("2026-09-22", "07:29"))).toBe(false);
  });
  it("accepte exactement 30 minutes avant le début", () => {
    expect(dansFenetreDemarrage(seance, combinerDateHeure("2026-09-22", "07:30"))).toBe(true);
  });
  it("accepte pendant la séance", () => {
    expect(dansFenetreDemarrage(seance, combinerDateHeure("2026-09-22", "09:00"))).toBe(true);
  });
  it("refuse à l'heure de fin (bornée, exclusive)", () => {
    expect(dansFenetreDemarrage(seance, combinerDateHeure("2026-09-22", "10:00"))).toBe(false);
  });
});

describe("dansFenetreSaisieManuelle", () => {
  it("autorise pendant la séance", () => {
    expect(dansFenetreSaisieManuelle("en_cours", null, new Date())).toBe(true);
  });
  it("autorise jusqu'à 24h après la clôture", () => {
    const cloture = new Date("2026-09-22T10:00:00");
    expect(dansFenetreSaisieManuelle("effectuee", cloture, new Date("2026-09-23T09:59:59"))).toBe(true);
  });
  it("refuse après 24h", () => {
    const cloture = new Date("2026-09-22T10:00:00");
    expect(dansFenetreSaisieManuelle("effectuee", cloture, new Date("2026-09-23T10:00:01"))).toBe(false);
  });
  it("refuse une séance annulée ou juste prévue", () => {
    expect(dansFenetreSaisieManuelle("annulee", null, new Date())).toBe(false);
    expect(dansFenetreSaisieManuelle("prevue", null, new Date())).toBe(false);
  });
});

describe("QR dynamique signé", () => {
  it("découpe le temps en tranches de 30s ancrées sur l'epoch", () => {
    const t = trancheTemporelle(new Date("2026-09-22T10:00:00.000Z"));
    expect(trancheTemporelle(new Date("2026-09-22T10:00:29.999Z"))).toBe(t);
    expect(trancheTemporelle(new Date("2026-09-22T10:00:30.000Z"))).toBe(t + 1);
  });

  it("instantDeTranche est l'inverse de trancheTemporelle", () => {
    const instant = new Date("2026-09-22T10:00:00.000Z");
    expect(instantDeTranche(trancheTemporelle(instant)).getTime()).toBe(instant.getTime());
  });

  it("construit puis analyse un QR signé valide", () => {
    expect(analyserQRSigne(construireQRSigne("sea_123", 12345, "abcDEF-_12"))).toEqual({ seanceId: "sea_123", tranche: 12345, hmac: "abcDEF-_12" });
  });
  it("rejette un contenu qui n'a pas le bon préfixe", () => {
    expect(analyserQRSigne("AUTRE|sea_123|12345:abc")).toBeNull();
  });
  it("rejette un contenu mal formé (segments, tranche non numérique, séparateur manquant)", () => {
    expect(analyserQRSigne("CIRAS|sea_123")).toBeNull();
    expect(analyserQRSigne("CIRAS|sea_123|abc:def")).toBeNull();
    expect(analyserQRSigne("CIRAS|sea_123|12345")).toBeNull();
    expect(analyserQRSigne("n'importe quoi")).toBeNull();
  });

  describe("qrSigneDansLaFenetre", () => {
    const horodatageDemarrage = new Date("2026-09-22T08:00:00.000Z");
    const heureFinPrevue = new Date("2026-09-22T10:00:00.000Z");

    it("accepte une tranche pendant la séance", () => {
      const tranche = trancheTemporelle(new Date("2026-09-22T09:00:00.000Z"));
      expect(qrSigneDansLaFenetre(tranche, horodatageDemarrage, heureFinPrevue)).toBe(true);
    });

    it("refuse une tranche antérieure au démarrage (au-delà de la grâce de 2s)", () => {
      const tranche = trancheTemporelle(new Date("2026-09-22T07:59:00.000Z"));
      expect(qrSigneDansLaFenetre(tranche, horodatageDemarrage, heureFinPrevue)).toBe(false);
    });

    it("accepte une tranche juste après heureFin (grâce hors ligne de 5 min)", () => {
      const tranche = trancheTemporelle(new Date(heureFinPrevue.getTime() + GRACE_HORLOGE_HORS_LIGNE_MS - DUREE_VALIDITE_QR_MS));
      expect(qrSigneDansLaFenetre(tranche, horodatageDemarrage, heureFinPrevue)).toBe(true);
    });

    it("refuse une tranche largement après la fin de la grâce hors ligne", () => {
      const tranche = trancheTemporelle(new Date(heureFinPrevue.getTime() + GRACE_HORLOGE_HORS_LIGNE_MS + 60_000));
      expect(qrSigneDansLaFenetre(tranche, horodatageDemarrage, heureFinPrevue)).toBe(false);
    });

    it("reste valide même vérifiée très longtemps après (scan différé synchronisé des heures plus tard)", () => {
      const tranche = trancheTemporelle(new Date("2026-09-22T09:05:00.000Z"));
      // La fonction ne dépend jamais de "maintenant" - seule la position de la tranche compte.
      expect(qrSigneDansLaFenetre(tranche, horodatageDemarrage, heureFinPrevue)).toBe(true);
    });
  });

  describe("qrRecentA (expiration du QR)", () => {
    const instant = new Date("2026-09-22T09:00:10.000Z");
    const courante = trancheTemporelle(instant);

    it("accepte le QR affiché à l'instant du scan", () => {
      expect(qrRecentA(courante, instant)).toBe(true);
    });
    it("accepte un QR remplacé depuis peu (deux tranches de retard)", () => {
      expect(qrRecentA(courante - TOLERANCE_QR_RETARD_TRANCHES, instant)).toBe(true);
    });
    it("refuse un QR plus ancien : une photo relayée expire", () => {
      expect(qrRecentA(courante - TOLERANCE_QR_RETARD_TRANCHES - 1, instant)).toBe(false);
      expect(qrRecentA(trancheTemporelle(new Date("2026-09-22T08:30:00.000Z")), instant)).toBe(false);
    });
    it("tolère une tranche d'avance (horloge du téléphone de l'enseignant), pas deux", () => {
      expect(qrRecentA(courante + TOLERANCE_QR_AVANCE_TRANCHES, instant)).toBe(true);
      expect(qrRecentA(courante + TOLERANCE_QR_AVANCE_TRANCHES + 1, instant)).toBe(false);
    });
  });
});

describe("distanceMetres", () => {
  it("retourne 0 pour deux points identiques", () => {
    expect(distanceMetres(4.26, 15.28, 4.26, 15.28)).toBeCloseTo(0, 3);
  });
  it("calcule une distance connue avec une précision raisonnable (~111km par degré de latitude)", () => {
    expect(distanceMetres(0, 0, 1, 0)).toBeCloseTo(111_195, -2);
  });
});

describe("decisionGeofence", () => {
  const campus = { lat: 4.26, lng: 15.28, rayon: 300, precision: 100 };

  it("accepte toujours quand le périmètre n'est pas configuré", () => {
    expect(decisionGeofence({ lat: 0, lng: 0 }, null)).toEqual({ ok: true });
  });

  it("accepte à l'intérieur du rayon", () => {
    expect(decisionGeofence({ lat: 4.26, lng: 15.28 }, campus)).toEqual({ ok: true });
  });

  it("refuse largement en dehors du rayon", () => {
    const r = decisionGeofence({ lat: 4.3, lng: 15.28 }, campus);
    expect(r.ok).toBe(false);
  });

  it("soustrait la précision GPS déclarée à la distance", () => {
    // ~55m du centre (à la limite du rayon 300m) avec une précision annoncée de 100m : la marge absorbe tout.
    const r = decisionGeofence({ lat: 4.2605, lng: 15.28, precision: 100 }, campus);
    expect(r.ok).toBe(true);
    // ~334m du centre, précision annoncée 100m : accepté avec une marge réglée à 100m, refusé avec 10m (défaut).
    expect(decisionGeofence({ lat: 4.263, lng: 15.28, precision: 100 }, campus).ok).toBe(true);
    expect(decisionGeofence({ lat: 4.263, lng: 15.28, precision: 100 }, { ...campus, precision: 10 }).ok).toBe(false);
  });

  it("plafonne la marge de précision à la valeur réglée (ne peut pas déjouer le périmètre)", () => {
    // ~1110m du centre, largement hors rayon même avec une précision délibérément gonflée à 10km.
    const r = decisionGeofence({ lat: 4.27, lng: 15.28, precision: 10_000 }, campus);
    expect(r.ok).toBe(false);
  });
});

describe("limites du justificatif (RG24)", () => {
  const absence = { heureValidation: new Date("2026-12-01T10:00:00Z"), statutValidationJustificatif: null, dateValidationJustificatif: null, nbDepotsJustificatif: 0 };

  it("laisse 7 jours après l'absence, puis 7 jours après un refus", () => {
    expect(limiteJustificatif(absence).getTime()).toBe(absence.heureValidation.getTime() + DELAI_JUSTIFICATIF_MS);
    const refus = new Date("2026-12-10T09:00:00Z");
    expect(limiteJustificatif({ ...absence, statutValidationJustificatif: "refuse", dateValidationJustificatif: refus, nbDepotsJustificatif: 1 })).toEqual(new Date(refus.getTime() + DELAI_JUSTIFICATIF_MS));
  });

  it("compte les dépôts restants, jamais en dessous de zéro", () => {
    expect(etatJustificatif(absence).depotsRestants).toBe(3);
    expect(etatJustificatif({ ...absence, nbDepotsJustificatif: 2 }).depotsRestants).toBe(1);
    expect(etatJustificatif({ ...absence, nbDepotsJustificatif: 5 }).depotsRestants).toBe(0);
  });
});

describe("redactionFicheOuverte", () => {
  it("laisse sept jours après la séance, le septième compris", () => {
    expect(redactionFicheOuverte("2026-12-28", "2026-12-28")).toBe(true);
    expect(redactionFicheOuverte("2026-12-28", "2027-01-04")).toBe(true);
    expect(redactionFicheOuverte("2026-12-28", "2027-01-05")).toBe(false);
  });
});
