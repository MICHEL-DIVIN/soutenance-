import { IsNotEmpty, IsOptional, IsString, MaxLength } from "class-validator";

export class ActivationDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(32)
  matricule!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(128)
  motDePasse!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(256)
  identifiantAppareil!: string;

  /** Marque, modèle et système du téléphone, tels que l'application les lit - montrés à la Scolarité. */
  @IsOptional()
  @IsString()
  @MaxLength(120)
  appareilDecrit?: string;
}
