import { PartialType } from "@nestjs/mapped-types";
import { IsIn, IsNotEmpty, IsOptional, IsString } from "class-validator";
import { STATUT_INSCRIPTION, type StatutInscription } from "../entities/enums.js";

export class CreerInscriptionDto {
  @IsString()
  @IsNotEmpty()
  etudiantId!: string;

  @IsString()
  @IsNotEmpty()
  classeId!: string;

  @IsString()
  @IsNotEmpty()
  anneeId!: string;

  @IsString()
  @IsNotEmpty()
  dateInscription!: string;

  @IsOptional()
  @IsIn(STATUT_INSCRIPTION)
  statut?: StatutInscription;
}

export class ModifierInscriptionDto extends PartialType(CreerInscriptionDto) {}
