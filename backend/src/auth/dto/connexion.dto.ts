import { IsIn, IsNotEmpty, IsOptional, IsString, MaxLength } from "class-validator";
import { CLIENT_SESSION, type ClientSession } from "../entities/enums.js";

export class ConnexionDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(128)
  identifiant!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(128)
  motDePasse!: string;

  @IsOptional()
  @IsIn(CLIENT_SESSION)
  client?: ClientSession;
}
