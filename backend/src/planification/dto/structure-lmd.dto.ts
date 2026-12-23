import { PartialType } from "@nestjs/mapped-types";
import { Transform } from "class-transformer";
import { ArrayMinSize, ArrayUnique, IsArray, IsBoolean, IsNotEmpty, IsOptional, IsString } from "class-validator";
import { TexteNettoye } from "../../common/validation/decorateurs.js";

/** Code court en majuscules, sans espaces de bord (« info » → « INFO »). */
const enMajuscules = () => Transform(({ value }) => (typeof value === "string" ? value.trim().toUpperCase() : value));

export class CreerCycleDto {
  @TexteNettoye()
  @IsString()
  @IsNotEmpty({ message: "Donnez le nom du cycle (Licence, Master…)." })
  nom!: string;
}

export class ModifierCycleDto extends PartialType(CreerCycleDto) {}

export class CreerFiliereDto {
  @TexteNettoye()
  @IsString()
  @IsNotEmpty({ message: "Donnez le nom de la filière." })
  nom!: string;

  @enMajuscules()
  @IsString()
  @IsNotEmpty({ message: "Donnez le code de la filière (INFO, RT…)." })
  code!: string;

  @IsString()
  @IsNotEmpty({ message: "Choisissez le cycle de la filière." })
  cycleId!: string;
}

export class ModifierFiliereDto extends PartialType(CreerFiliereDto) {}

export class CreerParcoursDto {
  @TexteNettoye()
  @IsString()
  @IsNotEmpty({ message: "Donnez le nom du parcours." })
  nom!: string;

  @IsOptional()
  @IsBoolean()
  troncCommun?: boolean;

  @IsString()
  @IsNotEmpty({ message: "Choisissez la filière du parcours." })
  filiereId!: string;

  /** Niveaux du parcours (« niv_L1 »…) : au moins un. Chacun lui donne ses deux semestres (S2n-1 et S2n pour le
   * niveau d'ordre n), créés ou retirés avec lui. */
  @IsArray()
  @ArrayMinSize(1, { message: "Un parcours couvre au moins un niveau." })
  @ArrayUnique({ message: "Un niveau ne figure qu'une fois dans le parcours." })
  @IsString({ each: true })
  niveauIds!: string[];
}

export class ModifierParcoursDto extends PartialType(CreerParcoursDto) {}
