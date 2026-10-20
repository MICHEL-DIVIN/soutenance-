import { PartialType } from "@nestjs/mapped-types";
import { IsNotEmpty, IsString } from "class-validator";
import { EstDate, TexteNettoye } from "../../common/validation/decorateurs.js";

export class CreerAnneeDto {
  @TexteNettoye()
  @IsString()
  @IsNotEmpty()
  libelle!: string;

  @EstDate()
  dateDebut!: string;

  @EstDate()
  dateFin!: string;
}

export class ModifierAnneeDto extends PartialType(CreerAnneeDto) {}

export class CreerSemestreDto {
  @IsString()
  @IsNotEmpty()
  anneeId!: string;

  @TexteNettoye()
  @IsString()
  @IsNotEmpty()
  libelle!: string;

  @EstDate()
  dateDebut!: string;

  @EstDate()
  dateFin!: string;
}

export class ModifierSemestreDto extends PartialType(CreerSemestreDto) {}
