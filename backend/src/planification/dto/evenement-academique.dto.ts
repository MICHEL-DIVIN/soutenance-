import { PartialType } from "@nestjs/mapped-types";
import { IsIn, IsNotEmpty, IsOptional, IsString } from "class-validator";
import { EstDate, TexteNettoye } from "../../common/validation/decorateurs.js";
import { PARITES_SEMESTRE, TYPES_EVENEMENT_ACADEMIQUE, type PariteSemestre, type TypeEvenementAcademique } from "../entities/enums.js";

export class CreerEvenementAcademiqueDto {
  @IsString()
  @IsNotEmpty()
  anneeId!: string;

  @IsIn(TYPES_EVENEMENT_ACADEMIQUE)
  type!: TypeEvenementAcademique;

  @TexteNettoye()
  @IsString()
  @IsNotEmpty()
  libelle!: string;

  @EstDate()
  dateDebut!: string;

  @EstDate()
  dateFin!: string;

  /** Absent/`null` = concerne tout le monde (congé, conseil pédagogique, concours...). */
  @IsOptional()
  @IsIn(PARITES_SEMESTRE)
  semestresConcernes?: PariteSemestre | null;
}

export class ModifierEvenementAcademiqueDto extends PartialType(CreerEvenementAcademiqueDto) {}
