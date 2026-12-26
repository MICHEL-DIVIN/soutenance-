import { PartialType } from "@nestjs/mapped-types";
import { Transform } from "class-transformer";
import { IsBoolean, IsInt, IsNotEmpty, IsOptional, IsString, Matches, Max, MaxLength, Min, ValidateIf } from "class-validator";
import { TexteNettoye } from "../../common/validation/decorateurs.js";
import { ChampsCatalogueDto } from "./structure-lmd.dto.js";

/** Référence facultative : chaîne, ou `null` pour la retirer. */
const refFacultative = () => [IsOptional(), ValidateIf((_: unknown, v: unknown) => v !== null), IsString()];
function RefFacultative(): PropertyDecorator {
  return (cible, cle) => refFacultative().forEach((d) => d(cible, cle));
}

/** Classe du catalogue : filière, cycle, niveau et parcours facultatifs. Avec un parcours seul, la filière (et le
 * cycle s'il en a un) sont ceux du parcours. */
export class CreerClasseDto extends ChampsCatalogueDto {
  @TexteNettoye()
  @IsString()
  @IsNotEmpty({ message: "Donnez le nom de la classe." })
  @MaxLength(120)
  nom!: string;

  @RefFacultative()
  @MaxLength(64)
  filiereId?: string | null;

  @RefFacultative()
  @MaxLength(64)
  cycleId?: string | null;

  /** Niveau (« niv_L1 »…). */
  @RefFacultative()
  @MaxLength(64)
  niveauId?: string | null;

  @RefFacultative()
  @MaxLength(64)
  parcoursId?: string | null;

  /** Code de la filière dans le matricule (LA, LC, AP, RT…), en majuscules ; vide → aucun. */
  @IsOptional()
  @Transform(({ value }) => (typeof value === "string" ? value.trim().toUpperCase() || null : value))
  @ValidateIf((_, v) => v !== null)
  @Matches(/^[A-Z]{2}$/, { message: "Le code de matricule compte deux lettres (LA, LC, AP, RT…)." })
  codeMatricule?: string | null;
}

export class ModifierClasseDto extends PartialType(CreerClasseDto) {}

/** Ouverture d'une classe pour une année (`classes_annees`) : salle facultative (classe itinérante sinon). */
export class CreerClasseAnneeDto {
  @IsString()
  @IsNotEmpty({ message: "Choisissez la classe." })
  @MaxLength(64)
  classeId!: string;

  @IsString()
  @IsNotEmpty({ message: "Choisissez l'année académique." })
  @MaxLength(64)
  anneeId!: string;

  @RefFacultative()
  @MaxLength(64)
  salleId?: string | null;

  /** Par défaut, le nom de la classe. */
  @IsOptional()
  @TexteNettoye()
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  libelle?: string;

  /** Par défaut, la capacité de la salle (0 sans salle). */
  @IsOptional()
  @IsInt({ message: "L'effectif maximal est un nombre entier." })
  @Min(0, { message: "L'effectif maximal ne peut pas être négatif." })
  @Max(2000)
  effectifMax?: number;

  /** Par défaut : itinérante si aucune salle n'est donnée. */
  @IsOptional()
  @IsBoolean()
  itinerante?: boolean;

  @IsOptional()
  @IsBoolean()
  actif?: boolean;
}

/** La classe et l'année d'une classe de l'année ne changent pas. */
export class ModifierClasseAnneeDto extends PartialType(CreerClasseAnneeDto) {}
