import { PartialType } from "@nestjs/mapped-types";
import { Transform } from "class-transformer";
import { ArrayMinSize, ArrayUnique, IsArray, IsNotEmpty, IsOptional, IsString } from "class-validator";
import { TexteNettoye } from "../../common/validation/decorateurs.js";

/** UE d'un parcours pour une année : regroupe des ECUE et se déroule au cours d'un ou de plusieurs semestres de son
 * parcours. Code et nom uniques dans l'année. */
export class CreerUniteDto {
  @TexteNettoye()
  @IsString()
  @IsNotEmpty({ message: "Donnez le nom de l'UE." })
  nom!: string;

  @Transform(({ value }) => (typeof value === "string" ? value.trim().toUpperCase() : value))
  @IsString()
  @IsNotEmpty({ message: "Donnez le code de l'UE." })
  code!: string;

  @IsString()
  @IsNotEmpty({ message: "Choisissez le parcours de l'UE." })
  parcoursId!: string;

  @IsString()
  @IsNotEmpty({ message: "Choisissez l'année académique de l'UE." })
  anneeId!: string;

  /** Semestres du parcours où se déroule l'UE (identifiants de `semestres`, au moins un). */
  @IsOptional()
  @IsArray()
  @ArrayMinSize(1, { message: "Choisissez au moins un semestre pour l'UE." })
  @ArrayUnique({ message: "Un semestre ne figure qu'une fois dans l'UE." })
  @IsString({ each: true })
  semestreIds?: string[];

  /** Ancienne forme (un seul semestre), encore acceptée : équivaut à `semestreIds: [semestreId]`. */
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  semestreId?: string;
}

export class ModifierUniteDto extends PartialType(CreerUniteDto) {}
