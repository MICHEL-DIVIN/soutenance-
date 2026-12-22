import { IsNotEmpty, IsOptional, IsString, Matches, MaxLength } from "class-validator";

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

  /** Preuve d'identité : la date de naissance du dossier, au format AAAA-MM-JJ... */
  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: "La date de naissance s'écrit AAAA-MM-JJ." })
  dateNaissance?: string;

  /** ... ou le code d'activation remis par la scolarité. */
  @IsOptional()
  @IsString()
  @MaxLength(12)
  code?: string;

  /** Marque, modèle et système du téléphone, tels que l'application les lit - montrés à la Scolarité. */
  @IsOptional()
  @IsString()
  @MaxLength(120)
  appareilDecrit?: string;
}
