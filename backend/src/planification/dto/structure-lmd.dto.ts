import { PartialType } from "@nestjs/mapped-types";
import { Transform } from "class-transformer";
import { IsBoolean, IsInt, IsNotEmpty, IsOptional, IsString, Max, MaxLength, Min, ValidateIf } from "class-validator";
import { TexteNettoye } from "../../common/validation/decorateurs.js";

/** Code court en majuscules, sans espaces de bord (« info » → « INFO »). */
export const enMajuscules = () => Transform(({ value }) => (typeof value === "string" ? value.trim().toUpperCase() : value));

/** Commentaire libre : vide → aucun. */
export const commentaireLibre = () => Transform(({ value }) => (typeof value === "string" ? value.trim() || null : value));

/** Colonnes communes aux tables du catalogue : commentaire et actif. */
export class ChampsCatalogueDto {
  @IsOptional()
  @commentaireLibre()
  @ValidateIf((_, v) => v !== null)
  @IsString()
  @MaxLength(500)
  commentaire?: string | null;

  @IsOptional()
  @IsBoolean()
  actif?: boolean;
}

export class CreerCycleDto extends ChampsCatalogueDto {
  @TexteNettoye()
  @IsString()
  @IsNotEmpty({ message: "Donnez le nom du cycle (Licence, Master…)." })
  @MaxLength(120)
  nom!: string;

  @enMajuscules()
  @IsString()
  @IsNotEmpty({ message: "Donnez le code du cycle (LIC, MAS…)." })
  @MaxLength(30)
  code!: string;

  @IsInt({ message: "Le nombre d'années du cycle est un entier." })
  @Min(1, { message: "Un cycle dure au moins un an." })
  @Max(10, { message: "Un cycle dure au plus dix ans." })
  nbAnnees!: number;
}

export class ModifierCycleDto extends PartialType(CreerCycleDto) {}

export class CreerFiliereDto extends ChampsCatalogueDto {
  @TexteNettoye()
  @IsString()
  @IsNotEmpty({ message: "Donnez le nom de la filière." })
  @MaxLength(120)
  nom!: string;

  @enMajuscules()
  @IsString()
  @IsNotEmpty({ message: "Donnez le code de la filière (INFO, RT…)." })
  @MaxLength(30)
  code!: string;
}

export class ModifierFiliereDto extends PartialType(CreerFiliereDto) {}

export class CreerParcoursDto extends ChampsCatalogueDto {
  @TexteNettoye()
  @IsString()
  @IsNotEmpty({ message: "Donnez le nom du parcours." })
  @MaxLength(120)
  nom!: string;

  @enMajuscules()
  @IsString()
  @IsNotEmpty({ message: "Donnez le code du parcours." })
  @MaxLength(30)
  code!: string;

  @IsOptional()
  @IsBoolean()
  troncCommun?: boolean;

  @IsString()
  @IsNotEmpty({ message: "Choisissez la filière du parcours." })
  @MaxLength(64)
  filiereId!: string;

  /** Cycle du parcours (facultatif) ; `null` pour le retirer. */
  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @IsString()
  @MaxLength(64)
  cycleId?: string | null;
}

export class ModifierParcoursDto extends PartialType(CreerParcoursDto) {}

/** Semestre du catalogue : filière, cycle et niveau obligatoires, parcours facultatif (semestre commun à la filière
 * sinon). `numero` (S1 à S10) doit être un semestre du niveau (S2n-1 ou S2n pour le niveau de rang n). */
export class CreerSemestreDto {
  @IsString()
  @IsNotEmpty({ message: "Choisissez la filière du semestre." })
  @MaxLength(64)
  filiereId!: string;

  @IsString()
  @IsNotEmpty({ message: "Choisissez le cycle du semestre." })
  @MaxLength(64)
  cycleId!: string;

  @IsString()
  @IsNotEmpty({ message: "Choisissez le niveau du semestre." })
  @MaxLength(64)
  niveauId!: string;

  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @IsString()
  @MaxLength(64)
  parcoursId?: string | null;

  @IsInt({ message: "Le numéro du semestre va de 1 à 10." })
  @Min(1, { message: "Le numéro du semestre va de 1 à 10." })
  @Max(10, { message: "Le numéro du semestre va de 1 à 10." })
  numero!: number;

  /** Facultatif : par défaut, code du parcours (ou filière-cycle) suivi de « -Sn ». */
  @IsOptional()
  @enMajuscules()
  @IsString()
  @IsNotEmpty()
  @MaxLength(30)
  code?: string;

  /** Facultatif : par défaut « Semestre n ». */
  @IsOptional()
  @TexteNettoye()
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  libelle?: string;

  @IsOptional()
  @IsBoolean()
  actif?: boolean;
}

export class ModifierSemestreDto extends PartialType(CreerSemestreDto) {}
