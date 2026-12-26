import { PartialType } from "@nestjs/mapped-types";
import { IsBoolean, IsNotEmpty, IsNumber, IsObject, IsOptional, IsString, Max, MaxLength, Min, ValidateIf } from "class-validator";
import { JsonBorne, TexteNettoye } from "../../common/validation/decorateurs.js";
import { ChampsCatalogueDto, enMajuscules } from "./structure-lmd.dto.js";

const CREDITS = { maxDecimalPlaces: 2 } as const;

/** UE du catalogue : UN semestre (qui donne sa filière, son cycle et son niveau), parcours facultatif. Code unique.
 * `anneeId` (facultatif) l'ouvre aussitôt pour cette année (`ues_annees`). */
export class CreerUniteDto extends ChampsCatalogueDto {
  @TexteNettoye()
  @IsString()
  @IsNotEmpty({ message: "Donnez le nom de l'UE." })
  @MaxLength(120)
  nom!: string;

  @enMajuscules()
  @IsString()
  @IsNotEmpty({ message: "Donnez le code de l'UE." })
  @MaxLength(30)
  code!: string;

  @IsString()
  @IsNotEmpty({ message: "Choisissez le semestre de l'UE." })
  @MaxLength(64)
  semestreId!: string;

  /** Par défaut, le parcours du semestre ; `null` : UE commune à la filière. */
  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @IsString()
  @MaxLength(64)
  parcoursId?: string | null;

  @IsOptional()
  @IsNumber(CREDITS, { message: "Les crédits sont un nombre (deux décimales au plus)." })
  @Min(0, { message: "Les crédits ne peuvent pas être négatifs." })
  @Max(999, { message: "Les crédits ne dépassent pas 999." })
  nbCredits?: number;

  /** Ouvre l'UE pour cette année à la création. */
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  anneeId?: string;
}

export class ModifierUniteDto extends PartialType(CreerUniteDto) {}

/** UE ouverte pour une année (`ues_annees`). */
export class CreerUeAnneeDto {
  @IsString()
  @IsNotEmpty({ message: "Choisissez l'UE." })
  @MaxLength(64)
  uniteId!: string;

  @IsString()
  @IsNotEmpty({ message: "Choisissez l'année académique." })
  @MaxLength(64)
  anneeId!: string;

  /** Par défaut, les crédits de l'UE du catalogue. */
  @IsOptional()
  @IsNumber(CREDITS)
  @Min(0)
  @Max(999)
  nbCredits?: number;

  @IsOptional()
  @IsBoolean()
  reconduite?: boolean;

  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @IsObject()
  @JsonBorne(2000)
  ajustements?: Record<string, unknown> | null;
}

export class ModifierUeAnneeDto {
  @IsOptional()
  @IsNumber(CREDITS)
  @Min(0)
  @Max(999)
  nbCredits?: number;

  @IsOptional()
  @IsBoolean()
  reconduite?: boolean;

  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @IsObject()
  @JsonBorne(2000)
  ajustements?: Record<string, unknown> | null;
}
