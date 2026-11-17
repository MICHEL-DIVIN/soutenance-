import { describe, expect, it } from "vitest";
import { lirePerimetre, voitToutEtablissement } from "./perimetre.js";
import { InvalideException } from "../common/exceptions/domain-exception.js";

describe("voitToutEtablissement", () => {
  it("la Scolarité et la Direction voient tout, avec ou sans périmètre précisé", () => {
    expect(voitToutEtablissement(["scolarite"])).toBe(true);
    expect(voitToutEtablissement(["direction"], "personnel")).toBe(true);
  });

  it("un enseignant seul ne voit que ses séances, même s'il demande le périmètre établissement", () => {
    expect(voitToutEtablissement(["enseignant"])).toBe(false);
    expect(voitToutEtablissement(["enseignant"], "etablissement")).toBe(false);
  });

  it("un étudiant ne voit jamais tout l'établissement", () => {
    expect(voitToutEtablissement(["etudiant"], "etablissement")).toBe(false);
  });

  it("un enseignant qui cumule un rôle administratif voit ses séances par défaut (espace Enseignant, mobile)", () => {
    expect(voitToutEtablissement(["enseignant", "scolarite"])).toBe(false);
    expect(voitToutEtablissement(["enseignant", "direction"], "personnel")).toBe(false);
  });

  it("le même enseignant voit tout quand l'écran Scolarité ou Direction demande le périmètre établissement", () => {
    expect(voitToutEtablissement(["enseignant", "scolarite"], "etablissement")).toBe(true);
    expect(voitToutEtablissement(["enseignant", "direction"], "etablissement")).toBe(true);
  });
});

describe("lirePerimetre", () => {
  it("accepte les deux valeurs connues et ignore un paramètre absent ou vide", () => {
    expect(lirePerimetre("etablissement")).toBe("etablissement");
    expect(lirePerimetre("personnel")).toBe("personnel");
    expect(lirePerimetre(undefined)).toBeUndefined();
    expect(lirePerimetre("")).toBeUndefined();
  });

  it("refuse une valeur inconnue", () => {
    expect(() => lirePerimetre("tout")).toThrow(InvalideException);
    try {
      lirePerimetre("tout");
    } catch (e) {
      expect((e as InvalideException).getStatus()).toBe(400);
      expect((e as InvalideException).getResponse()).toMatchObject({ code: "INVALIDE", erreur: expect.stringMatching(/Périmètre inconnu/) });
    }
  });
});
