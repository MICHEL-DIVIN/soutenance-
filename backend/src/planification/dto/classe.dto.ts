import { PartialType } from "@nestjs/mapped-types";
import { Transform } from "class-transformer";
import { IsNotEmpty, IsOptional, IsString, Matches } from "class-validator";
import { TexteNettoye } from "../../common/validation/decorateurs.js";

export class CreerClasseDto {
  @TexteNettoye()
  @IsString()
  @IsNotEmpty({ message: "Donnez le nom de la classe." })
  nom!: string;

  @IsString()
  @IsNotEmpty({ message: "Choisissez le parcours de la classe." })
  parcoursId!: string;

  /** Niveau (« niv_L1 »…) : l'un de ceux que le parcours couvre. */
  @IsString()
  @IsNotEmpty({ message: "Choisissez le niveau de la classe." })
  niveauId!: string;

  /** Code de la filière dans le matricule (LA, LC, AP, RT…), en majuscules ; vide → aucun. */
  @IsOptional()
  @Transform(({ value }) => (typeof value === "string" ? value.trim().toUpperCase() || null : value))
  @Matches(/^[A-Z]{2}$/, { message: "Le code de matricule compte deux lettres (LA, LC, AP, RT…)." })
  codeMatricule?: string | null;
}

export class ModifierClasseDto extends PartialType(CreerClasseDto) {}
