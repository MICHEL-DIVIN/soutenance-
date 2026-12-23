import { IsBoolean, IsNotEmpty, IsOptional, IsString, Matches } from "class-validator";

const DATE = /^\d{4}-\d{2}-\d{2}$/;

/** Changement d'enseignant sur un semestre d'une année (`semestreAnneeId`, id de `semestres_annees`) ou sur toute une
 * année (`anneeId`) - voir `AffectationsService.transferer`. */
export class TransfertEnseignantDto {
  @IsString()
  @IsNotEmpty()
  remplacantId!: string;

  @Matches(DATE, { message: "aPartirDu doit être une date AAAA-MM-JJ." })
  aPartirDu!: string;

  @IsOptional()
  @IsString()
  semestreAnneeId?: string;

  @IsOptional()
  @IsString()
  anneeId?: string;

  @IsOptional()
  @IsString()
  ueId?: string;

  @IsOptional()
  @IsString()
  classeId?: string;

  @IsOptional()
  @IsString()
  classeAnneeId?: string;

  @IsOptional()
  @IsBoolean()
  devenirTitulaire?: boolean;
}

/** Retrait d'un enseignant : successeur facultatif s'il n'a plus de cours à venir. */
export class RetraitEnseignantDto {
  @IsOptional()
  @IsString()
  remplacantId?: string;

  @Matches(DATE, { message: "aPartirDu doit être une date AAAA-MM-JJ." })
  aPartirDu!: string;
}
