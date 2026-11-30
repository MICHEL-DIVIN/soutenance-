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

  /** Application mobile : identifiant d'installation et description du téléphone, pour l'alerte de connexion
   * depuis un nouvel appareil. Facultatifs : une ancienne version de l'application ne les envoie pas. */
  @IsOptional()
  @IsString()
  @MaxLength(128)
  identifiantAppareil?: string;

  @IsOptional()
  @IsString()
  @MaxLength(160)
  appareilDecrit?: string;
}
