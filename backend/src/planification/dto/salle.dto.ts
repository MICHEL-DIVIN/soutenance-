import { PartialType } from "@nestjs/mapped-types";
import { IsInt, IsNotEmpty, IsPositive, IsString } from "class-validator";
import { TexteNettoye } from "../../common/validation/decorateurs.js";

export class CreerSalleDto {
  @TexteNettoye()
  @IsString()
  @IsNotEmpty()
  nom!: string;

  @IsInt()
  @IsPositive()
  capacite!: number;

  @TexteNettoye()
  @IsString()
  @IsNotEmpty()
  batiment!: string;
}

export class ModifierSalleDto extends PartialType(CreerSalleDto) {}
