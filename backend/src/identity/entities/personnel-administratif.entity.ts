import { ChildEntity, Column } from "typeorm";
import { UtilisateurEntity } from "./utilisateur.entity.js";
import { FONCTION_ADMINISTRATIVE, type FonctionAdministrative } from "./enums.js";

@ChildEntity("personnel")
export class PersonnelAdministratifEntity extends UtilisateurEntity {
  @Column({ type: "enum", enum: FONCTION_ADMINISTRATIVE, enumName: "fonction_administrative" })
  fonction!: FonctionAdministrative;
}
