import { PartialType } from "@nestjs/mapped-types";
import { IsIn, IsNotEmpty, IsString } from "class-validator";
import { TexteNettoye } from "../../common/validation/decorateurs.js";
import { NIVEAUX, type Niveau } from "../entities/enums.js";

export class CreerClasseDto {
  @TexteNettoye()
  @IsString()
  @IsNotEmpty()
  nom!: string;

  @TexteNettoye()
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
