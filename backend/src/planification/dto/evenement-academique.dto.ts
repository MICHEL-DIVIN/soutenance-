import { PartialType } from "@nestjs/mapped-types";
import { IsIn, IsNotEmpty, IsOptional, IsString } from "class-validator";
import { PARITES_SEMESTRE, TYPES_EVENEMENT_ACADEMIQUE, type PariteSemestre, type TypeEvenementAcademique } from "../entities/enums.js";

export class CreerEvenementAcademiqueDto {
  @IsString()
  @IsNotEmpty()
  anneeId!: string;

  @IsIn(TYPES_EVENEMENT_ACADEMIQUE)
  type!: TypeEvenementAcademique;

  @IsString()
  @IsNotEmpty()
  libelle!: string;

  @IsString()
  @IsNotEmpty()
  dateDebut!: string;

  @IsString()
  @IsNotEmpty()
  dateFin!: string;

  /** Absent/`null` = concerne tout le monde (congé, conseil pédagogique, concours...). */
  @IsOptional()
  @IsIn(PARITES_SEMESTRE)
  semestresConcernes?: PariteSemestre | null;
}

export class ModifierEvenementAcademiqueDto extends PartialType(CreerEvenementAcademiqueDto) {}
