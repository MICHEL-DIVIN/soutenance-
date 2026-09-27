import { PartialType } from "@nestjs/mapped-types";
import { IsNotEmpty, IsOptional, IsString } from "class-validator";

export class CreerDepartementDto {
  @IsString()
  @IsNotEmpty()
  nom!: string;

  /** Champ historique toléré pour les anciens clients, toujours remplacé par le serveur. */
  @IsOptional()
  @IsString()
  code?: string;
}

export class ModifierDepartementDto extends PartialType(CreerDepartementDto) {}
