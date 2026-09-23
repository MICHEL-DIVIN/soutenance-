import { IsIn, IsNotEmpty, IsOptional, IsString } from "class-validator";

export class JustifierDto {
  @IsOptional()
  @IsString()
  motif?: string;
}

export class DecisionJustificatifDto {
  @IsIn(["valide", "refuse"])
  @IsNotEmpty()
  decision!: "valide" | "refuse";
}
