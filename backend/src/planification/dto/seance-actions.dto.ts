import { IsNotEmpty, IsOptional, IsString } from "class-validator";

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
