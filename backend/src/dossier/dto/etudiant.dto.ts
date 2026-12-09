import { PartialType } from "@nestjs/mapped-types";
import { Type } from "class-transformer";
import { IsArray, IsIn, IsNotEmpty, IsOptional, IsString, MaxLength, ValidateNested } from "class-validator";
import { EstDate, TexteNettoye } from "../../common/validation/decorateurs.js";
import { LIENS_FILIATION, STATUT_INSCRIPTION, type LienFiliation, type StatutInscription } from "../entities/enums.js";

export class ParentSaisiDto {
  @TexteNettoye()
  @IsString()
  @IsNotEmpty()
  nom!: string;

  @TexteNettoye()
  @IsString()
  @IsNotEmpty()
  prenom!: string;

  @TexteNettoye()
  @IsString()
  @IsNotEmpty()
  contact!: string;

  @IsIn(LIENS_FILIATION)
  lienFiliation!: LienFiliation;
}

/** CU9 - première inscription : crée le compte étudiant (`en_attente_activation`) + sa première inscription,
 * lui attribue un matricule et envoie le SMS d'activation (voir `EtudiantsService.inscrireNouvelEtudiant`). */
export class InscrireEtudiantDto {
  @TexteNettoye()
  @IsString()
  @IsNotEmpty()
  nom!: string;

  @TexteNettoye()
  @IsString()
  @IsNotEmpty()
  prenom!: string;

  @EstDate()
  dateNaissance!: string;

  /** Facultatif : la secrétaire ne note pas toujours le numéro (complété plus tard, voir `renseignerTelephone`). */
  @IsOptional()
  @IsString()
  contact?: string;

  @IsString()
  @IsNotEmpty()
  classeId!: string;

  @EstDate()
  dateInscription!: string;

  /** Matricule de la liste de la Scolarité (« LIC-INFO1A-AP-01-26 »), repris tel quel. Obligatoire : l'application
   * n'attribue jamais de matricule. Le format est contrôlé par le service (`lireMatricule`), message explicite. */
  @IsString({ message: "Le matricule de la liste de la Scolarité est obligatoire." })
  @IsNotEmpty({ message: "Le matricule de la liste de la Scolarité est obligatoire." })
  @MaxLength(32)
  matricule!: string;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ParentSaisiDto)
  parents?: ParentSaisiDto[];
}

export class AjouterParentDto extends ParentSaisiDto {}

/** Correction de l'identité de l'étudiant lui-même (coquille au moment de l'inscription) - mêmes contrôles que
 * la création (téléphone valide, date de naissance plausible, identité pas déjà prise), voir
 * `EtudiantsService.modifierEtudiant`. */
export class ModifierEtudiantDto {
  @IsOptional()
  @TexteNettoye()
  @IsString()
  @IsNotEmpty()
  nom?: string;

  @IsOptional()
  @TexteNettoye()
  @IsString()
  @IsNotEmpty()
  prenom?: string;

  @IsOptional()
  @EstDate()
  dateNaissance?: string;

  @IsOptional()
  @TexteNettoye()
  @IsString()
  @IsNotEmpty()
  contact?: string;
}

/** Correction d'un parent déjà enregistré (coquille sur le nom, mauvais numéro...) - mêmes contrôles que la
 * création (téléphone valide, lien de filiation dans l'énumération, unicité Mère/Père), voir
 * `EtudiantsService.modifierParent`. */
export class ModifierParentDto extends PartialType(ParentSaisiDto) {}

/** Envoi libre d'un SMS ponctuel de la Scolarité vers un parent, en dehors des notifications automatiques
 * (absence, régularisation) - voir `EtudiantsService.envoyerMessageParent`. */
export class MessageParentDto {
  @TexteNettoye()
  @IsString()
  @IsNotEmpty()
  @MaxLength(300)
  message!: string;
}

/** Complète le numéro d'un étudiant inscrit sans téléphone, avant son activation (voir `renseignerTelephone`). */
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
