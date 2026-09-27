import { IsNotEmpty, IsString, MaxLength } from "class-validator";

export class ActivationDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(32)
  matricule!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(32)
  contact!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(128)
  motDePasse!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(256)
  identifiantAppareil!: string;
}
