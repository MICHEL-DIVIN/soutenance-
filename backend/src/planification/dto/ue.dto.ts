import { PartialType } from "@nestjs/mapped-types";
import { IsInt, IsNotEmpty, IsOptional, IsPositive, IsString, Max, Min, ValidateIf } from "class-validator";
import { TexteNettoye } from "../../common/validation/decorateurs.js";

export class CreerUeDto {
  @TexteNettoye()
  @IsString()
  @IsNotEmpty()
  nom!: string;

  /** Champ historique toléré pour les anciens clients, toujours remplacé par le serveur. */
  @IsOptional()
  @IsString()
  code?: string;

  @IsInt()
  @IsPositive()
  volumeHoraire!: number;

  /** Semestre du parcours LMD, S1…S10 : obligatoire, il décide des classes qui peuvent suivre l'UE. */
  @IsInt({ message: "Choisissez le semestre de l'UE (S1 à S10)." })
  @Min(1, { message: "Le semestre de l'UE va de S1 à S10." })
  @Max(10, { message: "Le semestre de l'UE va de S1 à S10." })
  semestreLmd!: number;

  @IsString()
  @IsNotEmpty()
  departementId!: string;

  @IsOptional()
  @IsString()
  titulaireId?: string | null;

  /** UE qui regroupe cet ECUE (RG3) ; `null` pour le retirer de son UE. */
  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @IsString()
  uniteId?: string | null;
}

export class ModifierUeDto extends PartialType(CreerUeDto) {}
