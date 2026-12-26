import { Type } from "class-transformer";
import { ArrayMaxSize, ArrayMinSize, IsArray, IsISO8601, IsNotEmpty, IsString, MaxLength, ValidateNested } from "class-validator";
import { ScannerDto } from "./scanner.dto.js";

/** Un scan tenté hors ligne, mis en file côté mobile puis rejoué au retour du réseau (CU9, CU10 hors ligne). */
export class ScanDiffereItemDto extends ScannerDto {
  /** Identifiant local de la file d'attente mobile - sert à corréler la réponse et à retirer l'item traité. */
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  idLocal!: string;

  /** Horodatage capturé côté client au moment du scan réel (pas de l'envoi) - sert au tri chronologique du
   * lot et à l'expiration du QR : sa tranche doit être celle affichée à cet instant (voir `qrRecentA`), et
   * l'instant ne peut pas être dans le futur. */
  @IsISO8601()
  horodatageScan!: string;
}

export class ScannerDiffereDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(50)
  @ValidateNested({ each: true })
  @Type(() => ScanDiffereItemDto)
  scans!: ScanDiffereItemDto[];
}
