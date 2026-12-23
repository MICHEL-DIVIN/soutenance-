import { PartialType } from "@nestjs/mapped-types";
import { IsInt, IsNotEmpty, IsString, Min } from "class-validator";
import { TexteNettoye } from "../../common/validation/decorateurs.js";

/** Contenu notionnel d'un ECUE (division des affaires pédagogiques). */
export class CreerContenuDto {
  @IsString()
  @IsNotEmpty()
  ecueId!: string;

  @TexteNettoye()
  @IsString()
  @IsNotEmpty()
  titre!: string;

  @TexteNettoye()
  @IsString()
  @IsNotEmpty()
  objectifPedagogique!: string;

  @IsInt()
  @Min(0)
  ordre!: number;
}

/** `ecueId` est accepté pour la forme mais un contenu ne change jamais d'ECUE. */
export class ModifierContenuDto extends PartialType(CreerContenuDto) {}

/** Nouvelle place du contenu dans le programme de son ECUE (les autres contenus sont renumérotés à partir de 1). */
export class DeplacerContenuDto {
  @IsInt()
  @Min(0)
  ordre!: number;
}
