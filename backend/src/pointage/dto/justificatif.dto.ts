import { IsIn, IsNotEmpty, IsOptional, IsString, MaxLength } from "class-validator";
import { TexteNettoye } from "../../common/validation/decorateurs.js";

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

  /** Obligatoire pour un refus (contrôlé par le service) : l'étudiant le lit dans son historique et la notification. */
  @IsOptional()
  @IsString()
  @TexteNettoye()
  @MaxLength(500)
  motif?: string;
}
