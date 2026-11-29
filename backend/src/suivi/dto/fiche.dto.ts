import { IsArray, IsNotEmpty, IsString } from "class-validator";

export class SoumettreFicheDto {
  @IsString()
  @IsNotEmpty()
  contenuTraite!: string;

  @IsString()
  remarques!: string;

  /** Chapitres cochés : facultatifs (liste vide acceptée) ; le contenu rédigé suffit à documenter la séance. */
  @IsArray()
  @IsString({ each: true })
  chapitreIds!: string[];
}
