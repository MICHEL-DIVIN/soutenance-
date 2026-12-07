import { PartialType } from "@nestjs/mapped-types";
import { Transform } from "class-transformer";
import { IsIn, IsNotEmpty, IsOptional, IsString, Matches } from "class-validator";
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

  /** Code de la filière dans le matricule (LA, LC, AP, RT…), en majuscules ; vide → aucun. */
  @IsOptional()
  @Transform(({ value }) => (typeof value === "string" ? value.trim().toUpperCase() || null : value))
  @Matches(/^[A-Z]{2}$/, { message: "Le code de matricule compte deux lettres (LA, LC, AP, RT…)." })
  codeMatricule?: string | null;
}

export class ModifierClasseDto extends PartialType(CreerClasseDto) {}
