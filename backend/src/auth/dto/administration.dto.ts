import { IsIn, IsNotEmpty, IsString, ValidateIf, MaxLength } from "class-validator";
import { TexteNettoye } from "../../common/validation/decorateurs.js";
import { FONCTION_ADMINISTRATIVE, type FonctionAdministrative } from "../../identity/entities/enums.js";

/** Compte de la division de la scolarité ou de la division des affaires pédagogiques, créé par l'administrateur. */
export class CreerPersonnelDto {
  @TexteNettoye()
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  nom!: string;

  @TexteNettoye()
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  prenom!: string;

  @TexteNettoye()
  @IsString()
  @IsNotEmpty()
  @MaxLength(30)
  contact!: string;

  @IsIn(FONCTION_ADMINISTRATIVE, { message: "Choisissez le service : scolarité ou pédagogique." })
  fonction!: FonctionAdministrative;
}

/** Rôle administratif d'un enseignant ; `null` pour le retirer. */
export class AttribuerRoleDto {
  @ValidateIf((_, v) => v !== null)
  @IsIn(FONCTION_ADMINISTRATIVE)
  roleAdministratif!: FonctionAdministrative | null;
}
