import { IsIn, IsNotEmpty, IsOptional, IsString } from "class-validator";

export class CreerEnseignantDto {
  @IsString()
  @IsNotEmpty()
  nom!: string;

  @IsString()
  @IsNotEmpty()
  prenom!: string;

  @IsString()
  @IsNotEmpty()
  contact!: string;

  @IsString()
  @IsNotEmpty()
  specialite!: string;

  @IsOptional()
  @IsIn(["Gestionnaire de scolarité", "Direction"])
  roleAdministratif?: "Gestionnaire de scolarité" | "Direction";
}
