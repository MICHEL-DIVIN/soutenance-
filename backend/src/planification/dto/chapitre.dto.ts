import { PartialType } from "@nestjs/mapped-types";
import { IsInt, IsNotEmpty, IsOptional, IsString, Min } from "class-validator";
import { TexteNettoye } from "../../common/validation/decorateurs.js";

export class CreerChapitreDto {
  @IsString()
  @IsNotEmpty()
  ueId!: string;

  @IsOptional()
  @IsString()
  parentId?: string | null;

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

export class ModifierChapitreDto extends PartialType(CreerChapitreDto) {}

export class DeplacerChapitreDto {
  @IsInt()
  @Min(0)
  ordre!: number;
}
