import { PartialType } from "@nestjs/mapped-types";
import { IsNotEmpty, IsString } from "class-validator";
import { TexteNettoye } from "../../common/validation/decorateurs.js";

/** UE : regroupe des ECUE (RG3). Le code est attribué par le serveur. */
export class CreerUniteDto {
  @TexteNettoye()
  @IsString()
  @IsNotEmpty()
  nom!: string;

  @IsString()
  @IsNotEmpty()
  departementId!: string;
}

export class ModifierUniteDto extends PartialType(CreerUniteDto) {}
