import { PartialType, PickType } from "@nestjs/mapped-types";
import { Type } from "class-transformer";
import { IsArray, IsNotEmpty, IsOptional, IsString, ValidateNested } from "class-validator";
import { EstDate, TexteNettoye } from "../../common/validation/decorateurs.js";

/** Un semestre du catalogue (« sem_S1 »…) tenu dans une année, avec ses dates. */
export class SemestreAnneeDto {
  @IsString()
  @IsNotEmpty({ message: "Choisissez le semestre (S1 à S10)." })
  semestreId!: string;

  @EstDate()
  dateDebut!: string;

  @EstDate()
  dateFin!: string;
}

export class CreerAnneeDto {
  @TexteNettoye()
  @IsString()
  @IsNotEmpty({ message: "Donnez le libellé de l'année (2026-2027…)." })
  libelle!: string;

  @EstDate()
  dateDebut!: string;

  @EstDate()
  dateFin!: string;

  /** Semestres tenus dans l'année, avec leurs dates (facultatif : ils s'ajoutent aussi un par un). */
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => SemestreAnneeDto)
  semestres?: SemestreAnneeDto[];
}

/** Libellé et dates de l'année ; ses semestres se gèrent par `POST /annees/:id/semestres` et `/semestres-annees/:id`. */
export class ModifierAnneeDto extends PartialType(PickType(CreerAnneeDto, ["libelle", "dateDebut", "dateFin"] as const)) {}

/** Seules les dates d'un semestre d'année changent : pour un autre semestre, supprimez-le et ajoutez l'autre. */
export class ModifierSemestreAnneeDto extends PartialType(PickType(SemestreAnneeDto, ["dateDebut", "dateFin"] as const)) {}
