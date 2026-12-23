import { PartialType, PickType } from "@nestjs/mapped-types";
import { Type } from "class-transformer";
import { IsArray, IsInt, IsNotEmpty, IsOptional, IsString, Max, Min, ValidateIf, ValidateNested } from "class-validator";
import { EstDate, TexteNettoye } from "../../common/validation/decorateurs.js";

/** Un semestre d'un parcours tenu dans une année, avec ses dates : soit un semestre précis (`semestreId`), soit un
 * numéro (`numero`, 1 à 10) qui vaut pour tous les parcours qui ont ce semestre. */
export class SemestreAnneeDto {
  @ValidateIf((o: SemestreAnneeDto) => o.numero === undefined)
  @IsString()
  @IsNotEmpty({ message: "Choisissez le semestre (ou donnez son numéro, S1 à S10)." })
  semestreId?: string;

  @IsOptional()
  @IsInt({ message: "Le numéro du semestre va de 1 à 10." })
  @Min(1, { message: "Le numéro du semestre va de 1 à 10." })
  @Max(10, { message: "Le numéro du semestre va de 1 à 10." })
  numero?: number;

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
