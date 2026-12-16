import { describe, expect, it } from "vitest";
import { deriverRoles } from "./roles.js";
import { EnseignantEntity } from "../identity/entities/enseignant.entity.js";
import { EtudiantEntity } from "../identity/entities/etudiant.entity.js";
import { PersonnelAdministratifEntity } from "../identity/entities/personnel-administratif.entity.js";
import { AdministrateurEntity } from "../identity/entities/administrateur.entity.js";

function enseignant(roleAdministratif: string | null): EnseignantEntity {
  return Object.assign(new EnseignantEntity(), { roleAdministratif });
}

describe("deriverRoles", () => {
  it("le super administrateur n'a que le rôle administrateur (aucun droit métier)", () => {
    expect(deriverRoles(new AdministrateurEntity())).toEqual(["administrateur"]);
  });

  it("un étudiant n'a que le rôle étudiant", () => {
    expect(deriverRoles(new EtudiantEntity())).toEqual(["etudiant"]);
  });

  it("un enseignant sans rôle administratif n'a que le rôle enseignant", () => {
    expect(deriverRoles(enseignant(null))).toEqual(["enseignant"]);
  });

  it("un enseignant avec roleAdministratif Direction cumule enseignant + direction", () => {
    expect(deriverRoles(enseignant("Direction"))).toEqual(["enseignant", "direction"]);
  });

  it("un enseignant avec roleAdministratif scolarité cumule enseignant + scolarite", () => {
    expect(deriverRoles(enseignant("Gestionnaire de scolarité"))).toEqual(["enseignant", "scolarite"]);
  });

  it("un enseignant avec un roleAdministratif non reconnu ne cumule rien", () => {
    expect(deriverRoles(enseignant("Autre chose"))).toEqual(["enseignant"]);
  });

  it("un personnel Direction a le rôle direction", () => {
    expect(deriverRoles(Object.assign(new PersonnelAdministratifEntity(), { fonction: "Direction" }))).toEqual(["direction"]);
  });

  it("un personnel Gestionnaire de scolarité a le rôle scolarite", () => {
    expect(
      deriverRoles(Object.assign(new PersonnelAdministratifEntity(), { fonction: "Gestionnaire de scolarité" })),
    ).toEqual(["scolarite"]);
  });
});
