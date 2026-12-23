import { PartialType } from "@nestjs/mapped-types";
import { Transform } from "class-transformer";
import { IsNotEmpty, IsString } from "class-validator";
import { TexteNettoye } from "../../common/validation/decorateurs.js";

/** UE d'un parcours pour une année : regroupe des ECUE, rattachée à un seul semestre (RG3). Code et nom uniques dans
 * l'année. */
export class CreerUniteDto {
  @TexteNettoye()
  @IsString()
  @IsNotEmpty({ message: "Donnez le nom de l'UE." })
  nom!: string;

  @Transform(({ value }) => (typeof value === "string" ? value.trim().toUpperCase() : value))
  @IsString()
  @IsNotEmpty({ message: "Donnez le code de l'UE." })
  code!: string;

  @IsString()
  @IsNotEmpty({ message: "Choisissez le parcours de l'UE." })
  parcoursId!: string;

  @IsString()
  @IsNotEmpty({ message: "Choisissez l'année académique de l'UE." })
  anneeId!: string;

  /** Semestre du catalogue (« sem_S1 » … « sem_S10 ») : obligatoire (RG3). */
  @IsString({ message: "Choisissez le semestre de l'UE (S1 à S10)." })
  @IsNotEmpty({ message: "Choisissez le semestre de l'UE (S1 à S10)." })
  semestreId!: string;
}

export class ModifierUniteDto extends PartialType(CreerUniteDto) {}
