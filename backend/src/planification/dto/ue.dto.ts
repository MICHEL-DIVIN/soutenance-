import { PartialType } from "@nestjs/mapped-types";
import { Transform } from "class-transformer";
import { IsInt, IsNotEmpty, IsOptional, IsPositive, IsString, ValidateIf } from "class-validator";
import { TexteNettoye } from "../../common/validation/decorateurs.js";

/** ECUE (table technique `ues`) : appartient toujours à une UE et se déroule dans le semestre de cette UE (RG3). */
export class CreerUeDto {
  @TexteNettoye()
  @IsString()
  @IsNotEmpty({ message: "Donnez le nom de l'ECUE." })
  nom!: string;

  @Transform(({ value }) => (typeof value === "string" ? value.trim().toUpperCase() : value))
  @IsString()
  @IsNotEmpty({ message: "Donnez le code de l'ECUE." })
  code!: string;

  @IsInt({ message: "Le volume horaire est un nombre entier d'heures." })
  @IsPositive({ message: "Le volume horaire doit être supérieur à zéro." })
  volumeHoraire!: number;

  @IsString()
  @IsNotEmpty({ message: "Choisissez l'UE qui regroupe cet ECUE." })
  uniteId!: string;

  /** Enseignant titulaire ; `null` pour le retirer. */
  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @IsString()
  titulaireId?: string | null;
}

export class ModifierUeDto extends PartialType(CreerUeDto) {}
