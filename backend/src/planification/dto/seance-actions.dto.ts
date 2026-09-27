import { IsNotEmpty, IsOptional, IsString } from "class-validator";

export class ReporterSeanceDto {
  @IsString()
  @IsNotEmpty()
  date!: string; // YYYY-MM-DD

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
