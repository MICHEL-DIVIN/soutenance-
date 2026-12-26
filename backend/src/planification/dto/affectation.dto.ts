import { IsBoolean, IsNotEmpty, IsOptional, IsString, Matches, MaxLength } from "class-validator";

const DATE = /^\d{4}-\d{2}-\d{2}$/;

/** Changement d'enseignant sur un semestre d'une année (`semestreAnneeId`, id de `semestres_annees`) ou sur toute une
 * année (`anneeId`) - voir `AffectationsService.transferer`. */
export class TransfertEnseignantDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  remplacantId!: string;

  @Matches(DATE, { message: "aPartirDu doit être une date AAAA-MM-JJ." })
  aPartirDu!: string;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  semestreAnneeId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  anneeId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  ueId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  classeId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  classeAnneeId?: string;

  @IsOptional()
  @IsBoolean()
  devenirTitulaire?: boolean;
}

/** Retrait d'un enseignant : successeur facultatif s'il n'a plus de cours à venir. */
export class RetraitEnseignantDto {
  @IsOptional()
  @IsString()
  @MaxLength(64)
  remplacantId?: string;

  @Matches(DATE, { message: "aPartirDu doit être une date AAAA-MM-JJ." })
  aPartirDu!: string;
}
