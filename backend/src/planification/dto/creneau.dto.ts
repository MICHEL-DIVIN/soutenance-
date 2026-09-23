import { PartialType } from "@nestjs/mapped-types";
import { IsIn, IsNotEmpty, IsString, Matches } from "class-validator";
import { JOURS, type Jour } from "../entities/enums.js";

const HEURE = /^([01]\d|2[0-3]):[0-5]\d$/;

export class CreerCreneauDto {
  @IsIn(JOURS)
  jour!: Jour;

  @Matches(HEURE, { message: "heureDebut doit être au format HH:MM." })
  heureDebut!: string;

  @Matches(HEURE, { message: "heureFin doit être au format HH:MM." })
  heureFin!: string;

  @IsString()
  @IsNotEmpty()
  ueId!: string;

  @IsString()
  @IsNotEmpty()
  enseignantId!: string;

  @IsString()
  @IsNotEmpty()
  classeId!: string;

  @IsString()
  @IsNotEmpty()
  salleId!: string;

  @IsString()
  @IsNotEmpty()
  semestreId!: string;
}

export class ModifierCreneauDto extends PartialType(CreerCreneauDto) {}
