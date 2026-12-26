import { PartialType } from "@nestjs/mapped-types";
import { IsInt, IsNotEmpty, IsOptional, IsPositive, IsString, MaxLength } from "class-validator";
import { TexteNettoye } from "../../common/validation/decorateurs.js";
import { ChampsCatalogueDto, enMajuscules } from "./structure-lmd.dto.js";

export class CreerSalleDto extends ChampsCatalogueDto {
  /** Facultatif : par défaut, le nom de la salle. */
  @IsOptional()
  @enMajuscules()
  @IsString()
  @IsNotEmpty()
  @MaxLength(30)
  code?: string;

  @TexteNettoye()
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  nom!: string;

  @IsInt()
  @IsPositive()
  capacite!: number;
}

export class ModifierSalleDto extends PartialType(CreerSalleDto) {}
