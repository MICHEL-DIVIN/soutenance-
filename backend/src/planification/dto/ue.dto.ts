import { PartialType } from "@nestjs/mapped-types";
import { IsInt, IsNotEmpty, IsNumber, IsOptional, IsPositive, IsString, Max, MaxLength, Min, ValidateIf } from "class-validator";
import { TexteNettoye } from "../../common/validation/decorateurs.js";
import { ChampsCatalogueDto, enMajuscules } from "./structure-lmd.dto.js";

/** ECUE (table technique `ues`) : appartient toujours à une UE et se déroule dans le semestre de cette UE. */
export class CreerUeDto extends ChampsCatalogueDto {
  @TexteNettoye()
  @IsString()
  @IsNotEmpty({ message: "Donnez le nom de l'ECUE." })
  @MaxLength(120)
  nom!: string;

  @enMajuscules()
  @IsString()
  @IsNotEmpty({ message: "Donnez le code de l'ECUE." })
  @MaxLength(30)
  code!: string;

  @IsInt({ message: "Le volume horaire est un nombre entier d'heures." })
  @IsPositive({ message: "Le volume horaire doit être supérieur à zéro." })
  volumeHoraire!: number;

  @IsString()
  @IsNotEmpty({ message: "Choisissez l'UE qui regroupe cet ECUE." })
  @MaxLength(64)
  uniteId!: string;

  /** Enseignant titulaire ; `null` pour le retirer. */
  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @IsString()
  @MaxLength(64)
  titulaireId?: string | null;

  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 }, { message: "Les crédits sont un nombre (deux décimales au plus)." })
  @Min(0)
  @Max(999)
  nbCredits?: number;

  @IsOptional()
  @IsInt({ message: "Le coefficient est un entier." })
  @IsPositive({ message: "Le coefficient est supérieur à zéro." })
  coef?: number;

  /** Note éliminatoire sur 20 ; `null` pour la retirer. */
  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(20)
  notePlancher?: number | null;
}

export class ModifierUeDto extends PartialType(CreerUeDto) {}
