import { ArrayNotEmpty, IsArray, IsNotEmpty, IsString } from "class-validator";

export class SoumettreFicheDto {
  @IsString()
  @IsNotEmpty()
  contenuTraite!: string;

  @IsString()
  remarques!: string;

  @IsArray()
  @ArrayNotEmpty()
  @IsString({ each: true })
  chapitreIds!: string[];
}
