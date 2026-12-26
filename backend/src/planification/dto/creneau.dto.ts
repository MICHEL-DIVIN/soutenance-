import { PartialType } from "@nestjs/mapped-types";
import { IsIn, IsNotEmpty, IsOptional, IsString, Matches, ValidateIf, MaxLength } from "class-validator";
import { JOURS, type Jour } from "../entities/enums.js";

const HEURE = /^([01]\d|2[0-3]):[0-5]\d$/;

/** Créneau d'un ECUE pour une classe d'une année : `classeAnneeId`, ou le couple `classeId` + `anneeId` (la classe
 * doit être ouverte pour cette année). Sans `anneeId`, l'année est celle où la classe est ouverte et l'UE de l'ECUE
 * aussi, si elle est unique. La salle est celle de la classe pour l'année. */
export class CreerCreneauDto {
  @IsIn(JOURS)
  jour!: Jour;

  @Matches(HEURE, { message: "heureDebut doit être au format HH:MM." })
  heureDebut!: string;

  @Matches(HEURE, { message: "heureFin doit être au format HH:MM." })
  heureFin!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  ueId!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  enseignantId!: string;

  @ValidateIf((o: CreerCreneauDto) => o.classeId === undefined)
  @IsString()
  @IsNotEmpty({ message: "Choisissez la classe de l'année (classeAnneeId), ou la classe et l'année." })
  @MaxLength(64)
  classeAnneeId?: string;

  @ValidateIf((o: CreerCreneauDto) => o.classeAnneeId === undefined)
  @IsString()
  @IsNotEmpty({ message: "Choisissez la classe." })
  @MaxLength(64)
  classeId?: string;

  @IsOptional()
  @IsString()
  @IsNotEmpty({ message: "Choisissez l'année académique de la classe." })
  @MaxLength(64)
  anneeId?: string;
}

export class ModifierCreneauDto extends PartialType(CreerCreneauDto) {}

/** Désignation d'une classe d'une année, telle qu'acceptée par l'API. */
export type ReferenceClasseAnnee = { classeAnneeId?: string; classeId?: string; anneeId?: string };

