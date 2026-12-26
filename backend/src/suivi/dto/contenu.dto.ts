import { PartialType } from "@nestjs/mapped-types";
import { IsInt, IsNotEmpty, IsOptional, IsString, Max, MaxLength, Min, ValidateIf } from "class-validator";
import { TexteNettoye } from "../../common/validation/decorateurs.js";

/** Contenu notionnel d'un ECUE (division des affaires pédagogiques). */
export class CreerContenuDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  ecueId!: string;

  @TexteNettoye()
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  titre!: string;

  @TexteNettoye()
  @IsString()
  @IsNotEmpty()
  @MaxLength(300)
  objectifPedagogique!: string;

  @IsInt()
  @Min(0)
  @Max(10000)
  ordre!: number;

  /** Contenu dont celui-ci est un sous-contenu (même ECUE) ; absent ou `null` pour un contenu de premier niveau. */
  @IsOptional()
  @ValidateIf((_o, v) => v !== null)
  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  contenuParentId?: string | null;
}

/** `ecueId` est accepté pour la forme mais un contenu ne change jamais d'ECUE. */
export class ModifierContenuDto extends PartialType(CreerContenuDto) {}

/** Nouvelle place du contenu dans le programme de son ECUE (les autres contenus sont renumérotés à partir de 1). */
export class DeplacerContenuDto {
  @IsInt()
  @Min(0)
  @Max(10000)
  ordre!: number;
}
