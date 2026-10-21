import { IsNotEmpty, IsOptional, IsString } from "class-validator";
import { EstDate } from "../../common/validation/decorateurs.js";

export class ReporterSeanceDto {
  @EstDate()
  date!: string;

  @IsOptional()
  @IsString()
  motif?: string;
}

export class ChangerSalleDto {
  @IsString()
  @IsNotEmpty()
  salleId!: string;
}

export class AffecterRemplacantDto {
  @IsOptional()
  @IsString()
  enseignantId?: string | null;
}
