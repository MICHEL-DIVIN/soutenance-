import { IsIn, IsOptional, IsString, MinLength } from "class-validator";

export class ModifierEnseignantDto {
  @IsOptional()
  @IsString()
  @MinLength(1)
  nom?: string;

  @IsOptional()
  @IsString()
  @MinLength(1)
  prenom?: string;

  @IsOptional()
  @IsString()
  @MinLength(1)
  contact?: string;

  @IsOptional()
  @IsString()
  @MinLength(1)
  specialite?: string;

  @IsOptional()
  @IsIn(["Gestionnaire de scolarité", "Direction", null])
  roleAdministratif?: "Gestionnaire de scolarité" | "Direction" | null;
}
