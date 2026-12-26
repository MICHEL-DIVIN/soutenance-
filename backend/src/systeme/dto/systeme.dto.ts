import { IsIn, IsNumber, IsOptional, IsString, ValidateIf, MaxLength } from "class-validator";

/** Chaque champ est facultatif ; `null` rend le réglage à la configuration du serveur. */
export class ModifierParametresDto {
  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @IsIn(["on", "off"])
  geofence?: "on" | "off" | null;

  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @IsNumber()
  campus_lat?: number | null;

  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @IsNumber()
  campus_lng?: number | null;

  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @IsNumber()
  campus_rayon?: number | null;

  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @IsNumber()
  campus_precision?: number | null;

  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @IsString()
  @MaxLength(15)
  sms_expediteur?: string | null;
}
