import { IsIn, IsNotEmpty, IsOptional, IsString } from "class-validator";
import { STATUT_INSCRIPTION, type StatutInscription } from "../entities/enums.js";
import { EstDate } from "../../common/validation/decorateurs.js";

/** Réinscription d'un étudiant déjà connu pour une année (la première inscription passe par `POST /etudiants`). */
export class CreerInscriptionDto {
  @IsString()
  @IsNotEmpty()
  etudiantId!: string;

  @IsString()
  @IsNotEmpty()
  classeId!: string;

  @IsString()
  @IsNotEmpty()
  anneeId!: string;

  @EstDate()
  dateInscription!: string;

  @IsOptional()
  @IsIn(STATUT_INSCRIPTION)
  statut?: StatutInscription;
}

/** Changement de classe ou de statut. L'étudiant et l'année d'une inscription ne se modifient jamais : ce serait
 * réécrire l'historique de quelqu'un d'autre ; on crée une nouvelle inscription à la place. */
export class ModifierInscriptionDto {
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  classeId?: string;

  @IsOptional()
  @IsIn(STATUT_INSCRIPTION)
  statut?: StatutInscription;

  @IsOptional()
  @EstDate()
  dateInscription?: string;
}
