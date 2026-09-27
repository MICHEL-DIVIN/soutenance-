import { IsIn, IsNotEmpty, IsOptional, IsString, MaxLength } from "class-validator";

export class JustifierDto {
  @IsOptional()
  @IsString()
  @MaxLength(500)
  motif?: string;
}

export class DecisionJustificatifDto {
  @IsIn(["valide", "refuse"])
  @IsNotEmpty()
  decision!: "valide" | "refuse";
}
