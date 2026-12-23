import { PartialType } from "@nestjs/mapped-types";
import { IsInt, IsNotEmpty, IsOptional, IsPositive, IsString } from "class-validator";
import { TexteNettoye } from "../../common/validation/decorateurs.js";
import { ChampsCatalogueDto, enMajuscules } from "./structure-lmd.dto.js";

export class CreerSalleDto extends ChampsCatalogueDto {
  /** Facultatif : par défaut, le nom de la salle. */
  @IsOptional()
  @enMajuscules()
  @IsString()
  @IsNotEmpty()
  code?: string;

  @TexteNettoye()
  @IsString()
  @IsNotEmpty()
  nom!: string;

  @IsInt()
  @IsPositive()
  capacite!: number;
}

export class ModifierSalleDto extends PartialType(CreerSalleDto) {}
