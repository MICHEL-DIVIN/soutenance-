import { IsLatitude, IsLongitude, IsNotEmpty, IsNumber, IsOptional, IsString } from "class-validator";

export class ScannerDto {
  @IsString()
  @IsNotEmpty()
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
  identifiantAppareil!: string;
}
