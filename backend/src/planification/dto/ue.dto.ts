import { PartialType } from "@nestjs/mapped-types";
import { IsInt, IsNotEmpty, IsOptional, IsPositive, IsString } from "class-validator";

export class CreerUeDto {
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

  @IsString()
  @IsNotEmpty()
  departementId!: string;

  @IsOptional()
  @IsString()
  titulaireId?: string | null;
}

export class ModifierUeDto extends PartialType(CreerUeDto) {}
