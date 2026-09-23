import { PartialType } from "@nestjs/mapped-types";
import { IsInt, IsNotEmpty, IsPositive, IsString } from "class-validator";

export class CreerSalleDto {
  @IsString()
  @IsNotEmpty()
  nom!: string;

  @IsInt()
  @IsPositive()
  capacite!: number;

  @IsString()
  @IsNotEmpty()
  batiment!: string;
}

export class ModifierSalleDto extends PartialType(CreerSalleDto) {}
