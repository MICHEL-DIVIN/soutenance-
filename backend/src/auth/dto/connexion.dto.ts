import { IsIn, IsNotEmpty, IsOptional, IsString } from "class-validator";
import { CLIENT_SESSION, type ClientSession } from "../entities/enums.js";

export class ConnexionDto {
  @IsString()
  @IsNotEmpty()
  identifiant!: string;

  @IsString()
  @IsNotEmpty()
  motDePasse!: string;

  @IsOptional()
  @IsIn(CLIENT_SESSION)
  client?: ClientSession;
}
