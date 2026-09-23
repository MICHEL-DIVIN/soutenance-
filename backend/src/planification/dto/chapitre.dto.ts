import { PartialType } from "@nestjs/mapped-types";
import { IsInt, IsNotEmpty, IsOptional, IsString, Min } from "class-validator";

export class CreerChapitreDto {
  @IsString()
  @IsNotEmpty()
  ueId!: string;

  @IsOptional()
  @IsString()
  parentId?: string | null;

  @IsString()
  @IsNotEmpty()
  titre!: string;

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
