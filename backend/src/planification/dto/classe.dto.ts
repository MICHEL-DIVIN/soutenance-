import { PartialType } from "@nestjs/mapped-types";
import { IsIn, IsNotEmpty, IsString } from "class-validator";
import { NIVEAUX, type Niveau } from "../entities/enums.js";

export class CreerClasseDto {
  @IsString()
  @IsNotEmpty()
  nom!: string;

  @IsString()
  @IsNotEmpty()
  filiere!: string;

  @IsIn(NIVEAUX)
  niveau!: Niveau;

  @IsString()
  @IsNotEmpty()
  departementId!: string;
}

export class ModifierClasseDto extends PartialType(CreerClasseDto) {}
