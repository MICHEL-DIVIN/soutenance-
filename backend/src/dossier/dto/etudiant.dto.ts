import { Type } from "class-transformer";
import { IsArray, IsDateString, IsIn, IsNotEmpty, IsOptional, IsString, ValidateNested } from "class-validator";
import { STATUT_INSCRIPTION, type StatutInscription } from "../entities/enums.js";

export class ParentSaisiDto {
  @IsString()
  @IsNotEmpty()
  nom!: string;

  @IsString()
  @IsNotEmpty()
  prenom!: string;

  @IsString()
  @IsNotEmpty()
  contact!: string;

  @IsString()
  @IsNotEmpty()
  lienFiliation!: string;
}

/** CU9 — première inscription : crée le compte étudiant (`en_attente_activation`) + sa première inscription,
 * lui attribue un matricule et envoie le SMS d'activation (voir `EtudiantsService.inscrireNouvelEtudiant`). */
export class InscrireEtudiantDto {
  @IsString()
  @IsNotEmpty()
  nom!: string;

  @IsString()
  @IsNotEmpty()
  prenom!: string;

  @IsDateString()
  dateNaissance!: string;

  /** Facultatif : la secrétaire ne note pas toujours le numéro (complété plus tard, voir `renseignerTelephone`). */
  @IsOptional()
  @IsString()
  contact?: string;

  @IsString()
  @IsNotEmpty()
  classeId!: string;

  @IsDateString()
  dateInscription!: string;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ParentSaisiDto)
  parents?: ParentSaisiDto[];
}

export class AjouterParentDto extends ParentSaisiDto {}

export class RenseignerTelephoneDto {
  @IsString()
  @IsNotEmpty()
  contact!: string;
}

export class ModifierInscriptionExistanteDto {
  @IsIn(STATUT_INSCRIPTION)
  statut!: StatutInscription;

  @IsOptional()
  @IsString()
  @IsNotEmpty()
  classeId?: string;
}
