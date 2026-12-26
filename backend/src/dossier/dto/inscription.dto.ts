import { IsIn, IsNotEmpty, IsOptional, IsString, ValidateIf, MaxLength } from "class-validator";
import { STATUT_INSCRIPTION, type StatutInscription } from "../entities/enums.js";
import { EstDate } from "../../common/validation/decorateurs.js";

/** Réinscription d'un étudiant déjà connu pour une année (la première inscription passe par `POST /etudiants`) : la
 * classe de l'année (`classeAnneeId`), ou la classe et l'année (`classeId` + `anneeId`, classe ouverte cette année). */
export class CreerInscriptionDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  etudiantId!: string;

  @ValidateIf((o: CreerInscriptionDto) => o.classeId === undefined)
  @IsString()
  @IsNotEmpty({ message: "Choisissez la classe de l'année (classeAnneeId), ou la classe et l'année." })
  @MaxLength(64)
  classeAnneeId?: string;

  @ValidateIf((o: CreerInscriptionDto) => o.classeAnneeId === undefined)
  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  classeId?: string;

  @ValidateIf((o: CreerInscriptionDto) => o.classeAnneeId === undefined)
  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  anneeId?: string;

  @EstDate()
  dateInscription!: string;

  @IsOptional()
  @IsIn(STATUT_INSCRIPTION)
  statut?: StatutInscription;
}

/** Changement de classe (dans la même année) ou de statut. L'étudiant et l'année d'une inscription ne se modifient
 * jamais : ce serait réécrire l'historique de quelqu'un d'autre ; on crée une nouvelle inscription à la place. */
export class ModifierInscriptionDto {
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  classeAnneeId?: string;

  /** Classe du catalogue : sa classe de l'année de l'inscription. */
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  classeId?: string;

  @IsOptional()
  @IsIn(STATUT_INSCRIPTION)
  statut?: StatutInscription;

  @IsOptional()
  @EstDate()
  dateInscription?: string;
}
