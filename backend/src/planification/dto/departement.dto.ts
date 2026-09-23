import { PartialType } from "@nestjs/mapped-types";
import { IsNotEmpty, IsString } from "class-validator";

export class CreerDepartementDto {
  @IsString()
  @IsNotEmpty()
  nom!: string;

  @IsString()
  @IsNotEmpty()
  code!: string;
}

export class ModifierDepartementDto extends PartialType(CreerDepartementDto) {}
