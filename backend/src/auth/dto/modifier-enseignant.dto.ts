import { IsIn, IsOptional, IsString, MinLength } from "class-validator";
import { TexteNettoye } from "../../common/validation/decorateurs.js";

export class ModifierEnseignantDto {
  @IsOptional()
  @TexteNettoye()
  @IsString()
  @MinLength(1)
  nom?: string;

  @IsOptional()
  @TexteNettoye()
  @IsString()
  @MinLength(1)
  prenom?: string;

  @IsOptional()
  @TexteNettoye()
  @IsString()
  @MinLength(1)
  contact?: string;

  @IsOptional()
  @TexteNettoye()
  @IsString()
  @MinLength(1)
  specialite?: string;

  @IsOptional()
  @IsIn(["Gestionnaire de scolarité", "Direction", null])
  roleAdministratif?: "Gestionnaire de scolarité" | "Direction" | null;
}
