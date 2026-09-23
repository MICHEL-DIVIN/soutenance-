import { PartialType } from "@nestjs/mapped-types";
import { IsNotEmpty, IsString } from "class-validator";

export class CreerAnneeDto {
  @IsString()
  @IsNotEmpty()
  libelle!: string;

  @IsString()
  @IsNotEmpty()
  dateDebut!: string;

  @IsString()
  @IsNotEmpty()
  dateFin!: string;
}
export class ModifierAnneeDto extends PartialType(CreerAnneeDto) {}

export class CreerSemestreDto {
  @IsString()
  @IsNotEmpty()
  anneeId!: string;

  @IsString()
  @IsNotEmpty()
  libelle!: string;

  @IsString()
  @IsNotEmpty()
  dateDebut!: string;

  @IsString()
  @IsNotEmpty()
  dateFin!: string;
}
export class ModifierSemestreDto extends PartialType(CreerSemestreDto) {}
