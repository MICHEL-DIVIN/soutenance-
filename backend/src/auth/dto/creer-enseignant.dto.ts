import { IsIn, IsNotEmpty, IsOptional, IsString, MaxLength } from "class-validator";
import { TexteNettoye } from "../../common/validation/decorateurs.js";

export class CreerEnseignantDto {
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

  @TexteNettoye()
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  specialite!: string;

  @IsOptional()
  @IsIn(["Gestionnaire de scolarité", "Direction"])
  roleAdministratif?: "Gestionnaire de scolarité" | "Direction";
}
