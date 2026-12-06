import { PartialType } from "@nestjs/mapped-types";
import { IsIn, IsNotEmpty, IsString } from "class-validator";
import { CYCLES, type Cycle } from "../entities/enums.js";
import { EstDate, TexteNettoye } from "../../common/validation/decorateurs.js";

export class CreerAnneeDto {
  @TexteNettoye()
  @IsString()
  @IsNotEmpty()
  libelle!: string;

  @EstDate()
  dateDebut!: string;

  @EstDate()
  dateFin!: string;
}

export class ModifierAnneeDto extends PartialType(CreerAnneeDto) {}

export class CreerSemestreDto {
  @IsString()
  @IsNotEmpty()
  anneeId!: string;

  @TexteNettoye()
  @IsString()
  @IsNotEmpty()
  libelle!: string;

  /** Licences (L1/L2/L3) ou masters : calendriers distincts, voir `semestre.entity.ts`. */
  @IsIn(CYCLES)
  cycle!: Cycle;

  /** 1er ou 2e semestre DU CYCLE - sert à dériver le numéro LMD par niveau (S1/S7/…), voir `semestre.entity.ts`. */
  @IsIn([1, 2])
  ordre!: 1 | 2;

  @EstDate()
  dateDebut!: string;

  @EstDate()
  dateFin!: string;
}

export class ModifierSemestreDto extends PartialType(CreerSemestreDto) {}
