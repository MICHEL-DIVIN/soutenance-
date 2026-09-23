import { IsNotEmpty, IsString } from "class-validator";

export class ActivationDto {
  @IsString()
  @IsNotEmpty()
  matricule!: string;

  @IsString()
  @IsNotEmpty()
  contact!: string;

  @IsString()
  @IsNotEmpty()
  motDePasse!: string;

  @IsString()
  @IsNotEmpty()
  identifiantAppareil!: string;
}
