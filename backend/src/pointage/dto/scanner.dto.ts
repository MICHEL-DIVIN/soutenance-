import { IsLatitude, IsLongitude, IsNotEmpty, IsNumber, IsOptional, IsString, MaxLength } from "class-validator";

export class ScannerDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(1024)
  contenu!: string;

  // Optionnels ici : une position manquante doit produire le code métier POSITION_REQUISE (voir
  // PointageService.scanner), pas un 400 générique de validation de DTO.
  @IsOptional()
  @IsLatitude()
  lat?: number;

  @IsOptional()
  @IsLongitude()
  lng?: number;

  @IsOptional()
  @IsNumber()
  precision?: number;

  @IsString()
  @IsNotEmpty()
  @MaxLength(256)
  identifiantAppareil!: string;
}
